import { afterEach, describe, expect, it, vi } from 'vitest';
import { scanFolder } from '../scan-folder';
import { fakeDirectory } from './fake-directory';

const HEADER = Uint8Array.of(1, 2, 3, 4);
const PIXELS = Uint16Array.of(5, 6, 7);

const bytes = async (blob: Blob | undefined) =>
  blob && [...new Uint8Array(await blob.arrayBuffer())];

/** Locks as browsers have them: each task waits for the one before. */
function installLocks() {
  let last: Promise<unknown> = Promise.resolve();
  const request = vi.fn(<T>(_name: string, task: () => Promise<T>) => {
    const run = last.then(task);
    last = run.catch(() => {});
    return run;
  });
  vi.stubGlobal(
    'navigator',
    Object.create(navigator, { locks: { value: { request } } })
  );
  return request;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('scanFolder', () => {
  it('gives two tabs that save at once a name each', async () => {
    const request = installLocks();
    const { files, folder, directory } = fakeDirectory();
    const saved = await Promise.all([
      folder.save('a', HEADER, PIXELS),
      scanFolder(directory).save('a', HEADER, Uint16Array.of(8)),
    ]);
    expect(saved.map(({ fileName }) => fileName)).toEqual(['a.tif', 'a-2.tif']);
    expect([...files.values()].map(({ size }) => size)).toEqual([10, 6]);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('leaves a file alone that another program made just then', async () => {
    const { files, control, folder } = fakeDirectory();
    control.onCreate = (name) => {
      if (name === 'a.tif') files.set(name, new Blob(['mine']));
    };
    const saved = await folder.save('a', HEADER, PIXELS);
    expect(saved.fileName).toBe('a-2.tif');
    expect(await files.get('a.tif')?.text()).toBe('mine');
  });

  it('deletes only its own empty file when a save fails', async () => {
    const { files, control, folder } = fakeDirectory();
    control.failAfter = 1;
    // Something else fills the file while this save is still writing.
    control.onFail = () => {
      files.set('a.tif', new Blob(['mine']));
    };
    await expect(folder.save('a', HEADER, PIXELS)).rejects.toThrow('full');
    expect([...files.keys()]).toEqual(['a.tif']);
  });

  it('writes header and samples, and never over another file', async () => {
    const { files, folder } = fakeDirectory();
    files.set('a.tif', new Blob(['mine']));
    const saved = await folder.save('a', HEADER, PIXELS);
    expect(saved).toMatchObject({ fileName: 'a-2.tif', bytes: 10 });
    expect(await files.get('a.tif')?.text()).toBe('mine');
    expect(await bytes(files.get('a-2.tif'))).toEqual([
      1, 2, 3, 4, 5, 0, 6, 0, 7, 0,
    ]);
    expect(await bytes(await saved.readPixels())).toEqual([5, 0, 6, 0, 7, 0]);
  });

  it('writes a large scan in pieces', async () => {
    const { folder, writes } = fakeDirectory();
    await folder.save('big', HEADER, new Uint16Array((1 << 22) + 1));
    expect(writes).toEqual([4, 1 << 23, 2]);
  });

  it('leaves no broken file behind when the disk fills up', async () => {
    const { files, control, folder } = fakeDirectory();
    control.failAfter = 1;
    await expect(folder.save('a', HEADER, PIXELS)).rejects.toThrow('full');
    expect(files.size).toBe(0);
  });

  it('rewrites and copies with another header, same samples', async () => {
    const { files, folder } = fakeDirectory();
    const saved = await folder.save('a', HEADER, PIXELS);
    await saved.rewrite(Uint8Array.of(9, 9));
    expect(await bytes(files.get('a.tif'))).toEqual([9, 9, 5, 0, 6, 0, 7, 0]);
    const copy = await saved.saveAs('b', HEADER);
    await saved.remove();
    expect([...files.keys()]).toEqual(['b.tif']);
    expect(await bytes(await copy.readPixels())).toEqual([5, 0, 6, 0, 7, 0]);
  });

  it('touches no file that something else has changed', async () => {
    const { files, folder } = fakeDirectory();
    const saved = await folder.save('a', HEADER, PIXELS);
    files.set('a.tif', new Blob(['edited..!!']));
    await expect(saved.readPixels()).rejects.toThrow('changed');
    await expect(saved.rewrite(HEADER)).rejects.toThrow('changed');
    await expect(saved.remove()).rejects.toThrow('changed');
    expect(await files.get('a.tif')?.text()).toBe('edited..!!');
  });

  it('notices when only the samples were changed, even after a rewrite', async () => {
    const { files, folder } = fakeDirectory();
    const saved = await folder.save('a', HEADER, PIXELS);
    const header = Uint8Array.of(9, 9, 9, 9);
    await saved.rewrite(header);
    await saved.readPixels();
    const edited = new Blob([header, Uint16Array.of(5, 6, 8)]);
    files.set('a.tif', edited);
    await expect(saved.readPixels()).rejects.toThrow('changed');
    await expect(saved.rewrite(HEADER)).rejects.toThrow('changed');
    await expect(saved.remove()).rejects.toThrow('changed');
    expect(files.get('a.tif')).toBe(edited);
  });
});
