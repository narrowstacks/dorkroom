import { describe, expect, it, vi } from 'vitest';
import { type DirectoryLike, scanFolder } from '../scan-folder';

const missing = () => new DOMException('missing', 'NotFoundError');

/** The few parts of a browser's folder that saving uses. A file's content
 *  changes only when its writer closes, as in Chrome. */
function fakeDirectory() {
  const files = new Map<string, Blob>();
  const control = { failAfter: Number.POSITIVE_INFINITY };
  const writes: number[] = [];
  const handle = (name: string) => ({
    getFile: async () => {
      const file = files.get(name);
      if (!file) throw missing();
      return file;
    },
    createWritable: async () => {
      const parts: BlobPart[] = [];
      return {
        write: async (part: Blob | ArrayBufferView<ArrayBuffer>) => {
          if (parts.length >= control.failAfter) {
            throw new DOMException('full', 'QuotaExceededError');
          }
          writes.push(part instanceof Blob ? part.size : part.byteLength);
          parts.push(part);
        },
        close: async () => {
          files.set(name, new Blob(parts));
        },
        abort: vi.fn(async () => {}),
      };
    },
  });
  const directory: DirectoryLike = {
    name: 'Scans',
    getFileHandle: async (name: string, options?: { create: boolean }) => {
      if (!files.has(name)) {
        if (!options?.create) throw missing();
        files.set(name, new Blob());
      }
      return handle(name);
    },
    removeEntry: async (name: string) => {
      files.delete(name);
    },
  };
  const folder = scanFolder(directory);
  return { files, control, writes, folder };
}

const HEADER = Uint8Array.of(1, 2, 3, 4);
const PIXELS = Uint16Array.of(5, 6, 7);

const bytes = async (blob: Blob | undefined) =>
  blob && [...new Uint8Array(await blob.arrayBuffer())];

describe('scanFolder', () => {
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
});
