import { vi } from 'vitest';
import { type DirectoryLike, scanFolder } from '../scan-folder';

const missing = () => new DOMException('missing', 'NotFoundError');

/** The few parts of a browser's folder that saving uses. A file's content
 *  changes only when its writer closes, as in Chrome. */
export function fakeDirectory() {
  const files = new Map<string, Blob>();
  /** When each content was written: one tick per new blob. */
  const ticks = new WeakMap<Blob, number>();
  let tick = 0;
  const control = {
    failAfter: Number.POSITIVE_INFINITY,
    /** Runs as a file is made, for what another program does just then. */
    onCreate: (_name: string): void => {},
    /** Runs just before a write fails. */
    onFail: (): void => {},
  };
  const writes: number[] = [];
  const handle = (name: string) => ({
    getFile: async () => {
      const file = files.get(name);
      if (!file) throw missing();
      const lastModified = ticks.get(file) ?? ++tick;
      ticks.set(file, lastModified);
      return new File([file], name, { lastModified });
    },
    createWritable: async () => {
      const parts: BlobPart[] = [];
      return {
        write: async (part: Blob | ArrayBufferView<ArrayBuffer>) => {
          if (parts.length >= control.failAfter) {
            control.onFail();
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
        control.onCreate(name);
      }
      return handle(name);
    },
    removeEntry: async (name: string) => {
      files.delete(name);
    },
  };
  const folder = scanFolder(directory);
  return { files, control, writes, folder, directory };
}
