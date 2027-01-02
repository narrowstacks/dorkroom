// What the backup and restore steps need from the phone, as small interfaces.
// `device.ts` implements them with expo-file-system and MMKV; the tests
// implement them with folders in memory that can fail on demand.
import type { RawCollection } from '@/lib/stored-collection';
import type { JournaledStore } from './journal';
import type { ByteSource, PatchableSink } from './zip';

export interface OpenSource extends ByteSource {
  close(): void;
}

export interface OpenSink extends PatchableSink {
  close(): void;
}

/** One flat folder of files. */
export interface FileFolder {
  /** Every file's name and size in bytes; empty when there is no folder. */
  list(): Map<string, number>;
  open(name: string): OpenSource;
  /** A new, empty file. Throws when the name is in use. */
  create(name: string): OpenSink;
  readText(name: string): Promise<string>;
  /** Replaces the file as a whole: never leaves half of it. */
  writeText(name: string, text: string): Promise<void>;
  /** Does nothing when there is no such file. */
  remove(name: string): void;
}

/** A value kept in another store than the film log. */
export interface Slot<T> {
  read(): T;
  write(value: T): void;
}

export interface BackupDevice {
  /** The film log store. */
  log: JournaledStore;
  timerPresets: Slot<RawCollection>;
  favorites: Slot<string[]>;
  /** The frames' photos. */
  photos: FileFolder;
  /** Kept with the app's documents: the safety copy and the restore's notes. */
  safety: FileFolder;
  /** Temporary files. */
  scratch: FileFolder;
  freeBytes(): number;
  now(): Date;
  appVersion: string;
}
