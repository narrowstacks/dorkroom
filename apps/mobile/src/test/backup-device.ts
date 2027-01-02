import type { JournaledStore } from '@/lib/backup/journal';
// An in-memory `BackupDevice` for the backup tests: real bytes, real steps, and
// a switch to make the disk fail or the app "close" at a chosen point.
import type { BackupDevice, FileFolder, OpenSource } from '@/lib/backup/ports';

/** A file's bytes as an `OpenSource`. */
export function sourceOf(bytes: Uint8Array): OpenSource {
  return {
    size: bytes.length,
    read: (offset, length) => bytes.slice(offset, offset + length),
    close: () => {},
  };
}

export const utf8 = (text: string): Uint8Array =>
  new TextEncoder().encode(text);

export interface MemoryFolder extends FileFolder {
  files: Map<string, Uint8Array>;
  /** Called before each write; throw to fail it. */
  beforeWrite: (name: string) => void;
}

export function memoryFolder(
  initial: Record<string, Uint8Array> = {}
): MemoryFolder {
  const files = new Map(Object.entries(initial));
  const bytesOf = (name: string): Uint8Array => {
    const bytes = files.get(name);
    if (!bytes) throw new Error(`No file ${name}`);
    return bytes;
  };
  const folder: MemoryFolder = {
    files,
    beforeWrite: () => {},
    list: () => new Map([...files].map(([name, b]) => [name, b.length])),
    open: (name) => sourceOf(bytesOf(name)),
    create: (name) => {
      if (files.has(name)) throw new Error(`File ${name} exists`);
      if (name.includes('/')) throw new Error(`Not a file name: ${name}`);
      files.set(name, new Uint8Array(0));
      return {
        write: (bytes) => {
          folder.beforeWrite(name);
          const old = bytesOf(name);
          const next = new Uint8Array(old.length + bytes.length);
          next.set(old);
          next.set(bytes, old.length);
          files.set(name, next);
        },
        patch: (offset, bytes) => bytesOf(name).set(bytes, offset),
        close: () => {},
      };
    },
    readText: async (name) => new TextDecoder().decode(bytesOf(name)),
    writeText: async (name, text) => {
      folder.beforeWrite(name);
      files.set(name, utf8(text));
    },
    remove: (name) => void files.delete(name),
  };
  return folder;
}

export interface MemoryStore extends JournaledStore {
  values: Map<string, string>;
  /** Called before each set; throw to fail it. */
  beforeSet: (key: string) => void;
}

export function memoryStore(initial: Record<string, string> = {}): MemoryStore {
  const values = new Map(Object.entries(initial));
  const store: MemoryStore = {
    values,
    beforeSet: () => {},
    getString: (key) => values.get(key),
    set: (key, value) => {
      store.beforeSet(key);
      values.set(key, value);
    },
    remove: (key) => values.delete(key),
  };
  return store;
}

export interface MemoryDevice extends BackupDevice {
  log: MemoryStore;
  photos: MemoryFolder;
  safety: MemoryFolder;
  scratch: MemoryFolder;
}

export function memoryDevice(
  log: Record<string, string> = {},
  photos: Record<string, Uint8Array> = {}
): MemoryDevice {
  let presets: ReturnType<BackupDevice['timerPresets']['read']> = {
    records: [],
    quarantine: [],
  };
  let favorites: string[] = [];
  return {
    log: memoryStore(log),
    timerPresets: {
      read: () => presets,
      write: (value) => {
        presets = value;
      },
    },
    favorites: {
      read: () => favorites,
      write: (value) => {
        favorites = value;
      },
    },
    photos: memoryFolder(photos),
    safety: memoryFolder(),
    scratch: memoryFolder(),
    freeBytes: () => 1e12,
    now: () => new Date('2027-01-02T12:00:00.000Z'),
    appVersion: '2026.10.30',
  };
}
