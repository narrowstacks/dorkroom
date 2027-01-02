/**
 * Saves scans straight into a folder the person picked, in Chrome and Edge.
 * A file is written in pieces as it goes, so saving 100 MB needs no second
 * copy in memory, and no file that was there before is ever replaced.
 */

/** A scan's file as this page wrote it. */
export interface SavedScan {
  fileName: string;
  bytes: number;
  /** Reads the file's samples back. Rejects when the file is gone or is no
   *  longer as it was written. */
  readPixels: () => Promise<Blob>;
  /** Replaces what comes before the samples. The browser writes a copy and
   *  swaps it in at the end, so a failure leaves the file as it was. */
  rewrite: (header: Uint8Array<ArrayBuffer>) => Promise<void>;
  /** Writes the same samples to another file beside this one. */
  saveAs: (stem: string, header: Uint8Array<ArrayBuffer>) => Promise<SavedScan>;
  /** Deletes the file, unless something else has changed it. */
  remove: () => Promise<void>;
}

export interface ScanFolder {
  name: string;
  save: (
    stem: string,
    header: Uint8Array<ArrayBuffer>,
    pixels: Uint16Array<ArrayBuffer> | Blob
  ) => Promise<SavedScan>;
}

/** The parts of a browser's file and folder handles that saving uses. */
interface FileLike {
  getFile: () => Promise<File>;
  createWritable: () => Promise<{
    write: (
      data: Blob | Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer>
    ) => Promise<void>;
    close: () => Promise<void>;
    abort: () => Promise<void>;
  }>;
}

export interface DirectoryLike {
  name: string;
  getFileHandle: (
    name: string,
    options?: { create: boolean }
  ) => Promise<FileLike>;
  removeEntry: (name: string) => Promise<void>;
}

/** Not in TypeScript's own browser types yet. */
type PickDirectory = (options: {
  id: string;
  mode: 'readwrite';
  startIn: 'pictures';
}) => Promise<FileSystemDirectoryHandle>;

declare global {
  interface Window {
    showDirectoryPicker?: PickDirectory;
  }
}

/** Samples written at a time: 8 MB. */
const SAMPLES_PER_WRITE = 1 << 22;

const isNamed = (cause: unknown, name: string): cause is DOMException =>
  cause instanceof DOMException && cause.name === name;

export const canPickFolder = () => window.showDirectoryPicker !== undefined;

/** Asks for a folder. Null when the person closes the picker. */
export async function pickScanFolder(): Promise<ScanFolder | null> {
  if (!window.showDirectoryPicker) return null;
  try {
    return scanFolder(
      await window.showDirectoryPicker({
        id: 'dorkroom-scan',
        mode: 'readwrite',
        startIn: 'pictures',
      })
    );
  } catch (cause) {
    if (isNamed(cause, 'AbortError')) return null;
    throw cause;
  }
}

/**
 * Makes `stem.tif`, or the first of `stem-2.tif`, `stem-3.tif` that is free.
 * The browser cannot ask for a file only if it is new, so one that turns out
 * to have something in it was made by another program a moment ago: it is left
 * alone, and the next name is tried.
 */
async function createFile(folder: DirectoryLike, stem: string) {
  for (let n = 1; ; n++) {
    const fileName = n === 1 ? `${stem}.tif` : `${stem}-${n}.tif`;
    try {
      // eslint-disable-next-line react-doctor/async-await-in-loop -- each name is tried only when the one before is taken
      await folder.getFileHandle(fileName);
    } catch (cause) {
      if (isNamed(cause, 'NotFoundError')) {
        const handle = await folder.getFileHandle(fileName, { create: true });
        if ((await handle.getFile()).size === 0) return { fileName, handle };
      } else if (!isNamed(cause, 'TypeMismatchError')) {
        // A folder with that name makes it taken. Anything else is trouble.
        throw cause;
      }
    }
  }
}

/**
 * Lets one tab at a time choose a name and write to it. Two tabs could
 * otherwise find the same name free, and the last to finish would win.
 * Browsers without locks carry on without: the name is still checked.
 */
function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  // Older browsers have none, whatever the types say.
  const locks: LockManager | null | undefined = navigator.locks;
  return locks ? locks.request('dorkroom-scan-save', task) : task();
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((value, i) => value === b[i]);

/** Writes a whole file. It keeps its old content until the last step. */
async function writeScan(
  handle: FileLike,
  header: Uint8Array<ArrayBuffer>,
  pixels: Uint16Array<ArrayBuffer> | Blob
) {
  const file = await handle.createWritable();
  try {
    await file.write(header);
    if (pixels instanceof Blob) {
      await file.write(pixels);
    } else {
      for (let at = 0; at < pixels.length; at += SAMPLES_PER_WRITE) {
        // eslint-disable-next-line react-doctor/async-await-in-loop -- a file is written in order, a piece at a time
        await file.write(pixels.subarray(at, at + SAMPLES_PER_WRITE));
      }
    }
    await file.close();
  } catch (cause) {
    await file.abort().catch(() => {});
    throw cause;
  }
}

export function scanFolder(folder: DirectoryLike): ScanFolder {
  const self: ScanFolder = {
    name: folder.name,
    async save(stem, firstHeader, pixels) {
      const { fileName, handle } = await oneAtATime(async () => {
        const created = await createFile(folder, stem);
        try {
          await writeScan(created.handle, firstHeader, pixels);
        } catch (cause) {
          // Only the file made a moment ago is taken away, and only while it
          // is still empty: content arrives all at once, at the end.
          const isOurs = await created.handle.getFile().then(
            ({ size }) => size === 0,
            () => false
          );
          if (isOurs)
            await folder.removeEntry(created.fileName).catch(() => {});
          throw cause;
        }
        return created;
      });

      let header = firstHeader;
      /** When this page last wrote the file. Null, which matches no file, when
       *  the browser can't say: better to refuse than to touch another's work. */
      const writtenAt = () =>
        handle.getFile().then(
          ({ lastModified }) => lastModified,
          () => null
        );
      let version = await writtenAt();
      const pixelBytes =
        pixels instanceof Blob ? pixels.size : pixels.byteLength;
      const readPixels = async () => {
        const file = await handle.getFile();
        const start = await file.slice(0, header.length).arrayBuffer();
        if (
          file.lastModified !== version ||
          file.size !== header.length + pixelBytes ||
          !sameBytes(new Uint8Array(start), header)
        ) {
          throw new Error(`${fileName} was changed since it was saved.`);
        }
        return file.slice(header.length);
      };
      return {
        fileName,
        bytes: header.length + pixelBytes,
        readPixels,
        async rewrite(next) {
          await writeScan(handle, next, await readPixels());
          header = next;
          version = await writtenAt();
        },
        saveAs: async (nextStem, next) =>
          self.save(nextStem, next, await readPixels()),
        async remove() {
          await readPixels();
          await folder.removeEntry(fileName);
        },
      };
    },
  };
  return self;
}
