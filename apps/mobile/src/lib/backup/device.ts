// The phone behind `ports.ts`: expo-file-system's file handles, which read and
// write one chunk at a time, and the app's MMKV stores. Native, so check
// changes on a device; what runs over it is tested with folders in memory.
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { getFavoriteIds, setFavoriteIds } from '@/lib/favorites-store';
import { photoDir } from '@/lib/film-log-photos';
import { storage as filmLogStorage } from '@/lib/film-log-storage';
import {
  isReadOnly,
  quarantineKey,
  readRawCollection,
} from '@/lib/stored-collection';
import { timerPresetSchema } from '@/lib/timer/presets';
import {
  KEYS as TIMER_KEYS,
  storage as timerStorage,
} from '@/lib/timer/presets-storage';
import { folderName, type SavedBackup } from './backup-text';
import type { BackupDevice, FileFolder, OpenSink, OpenSource } from './ports';

const COPY_CHUNK = 1024 * 1024;

function openSource(file: File): OpenSource {
  const handle = file.open(FileMode.ReadOnly);
  return {
    size: handle.size ?? 0,
    read(offset, length) {
      if (handle.offset !== offset) handle.offset = offset;
      return handle.readBytes(length);
    },
    close: () => handle.close(),
  };
}

function openSink(file: File): OpenSink {
  const handle = file.open(FileMode.WriteOnly);
  let end = 0;
  return {
    write(bytes) {
      handle.writeBytes(bytes);
      end += bytes.length;
    },
    patch(offset, bytes) {
      handle.offset = offset;
      handle.writeBytes(bytes);
      handle.offset = end;
    },
    close: () => handle.close(),
  };
}

/** The folder is looked up when used: the root layout imports this file, so a
 * phone that reports no document folder must not fail here. */
function folderAt(locate: () => Directory): FileFolder {
  const fileAt = (name: string) => new File(locate(), name);
  const ensure = (): void => {
    const directory = locate();
    if (!directory.exists) {
      directory.create({ intermediates: true, idempotent: true });
    }
  };
  return {
    list() {
      const directory = locate();
      const sizes = new Map<string, number>();
      if (!directory.exists) return sizes;
      for (const item of directory.list()) {
        if (item instanceof File) sizes.set(item.name, item.size);
      }
      return sizes;
    },
    open: (name) => openSource(fileAt(name)),
    create(name) {
      ensure();
      const file = fileAt(name);
      // Throws when the file exists: nothing here may replace one.
      file.create();
      return openSink(file);
    },
    readText: (name) => fileAt(name).text(),
    async writeText(name, text) {
      ensure();
      const draft = fileAt(`${name}.draft`);
      draft.create({ overwrite: true });
      draft.write(text);
      await draft.move(fileAt(name), { overwrite: true });
    },
    remove(name) {
      const file = fileAt(name);
      if (file.exists) file.delete();
    },
  };
}

const scratchDir = () => new Directory(Paths.cache, 'film-log-backup');

export const backupDevice: BackupDevice = {
  log: filmLogStorage,
  timerPresets: {
    read: () =>
      readRawCollection(timerStorage, TIMER_KEYS.presets, timerPresetSchema),
    write({ records, quarantine }) {
      if (isReadOnly(timerStorage)) return;
      const unreadable = JSON.stringify(quarantine);
      const presets = JSON.stringify(records);
      // First, so a preset is never in neither place.
      if (quarantine.length > 0) {
        timerStorage.set(quarantineKey(TIMER_KEYS.presets), unreadable);
      }
      if (timerStorage.getString(TIMER_KEYS.presets) !== presets) {
        timerStorage.set(TIMER_KEYS.presets, presets);
      }
    },
  },
  favorites: { read: getFavoriteIds, write: setFavoriteIds },
  photos: folderAt(() => new Directory(photoDir())),
  safety: folderAt(() => new Directory(Paths.document, 'film-log-safety')),
  scratch: folderAt(scratchDir),
  freeBytes: () => Paths.availableDiskSpace ?? Number.POSITIVE_INFINITY,
  now: () => new Date(),
  appVersion: Constants.expoConfig?.version ?? '',
};

/** Lets the app draw and take a tap on Cancel between chunks. */
export const pause = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

export const scratchUri = (fileName: string): string =>
  new File(scratchDir(), fileName).uri;

// --- Picking a file to restore -------------------------------------------------

export interface PickedFile {
  name: string;
  source: OpenSource;
  readText: () => Promise<string>;
  /** Closes the file and deletes the picker's copy, which can be gigabytes. */
  discard: () => void;
}

/** Opens the system file picker. Undefined when nothing was chosen. Every file
 * type is offered: providers label archives and JSON in too many ways. */
export async function pickBackupFile(): Promise<PickedFile | undefined> {
  // The copy is needed: a cloud provider's own file may not allow reading from
  // the middle, and an archive's directory is at its end.
  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
  });
  const asset = result.assets?.[0];
  if (!asset) return undefined;
  const file = new File(asset.uri);
  const source = openSource(file);
  let open = true;
  return {
    name: asset.name,
    source,
    readText: () => file.text(),
    discard() {
      if (!open) return;
      open = false;
      source.close();
      if (file.exists) file.delete();
    },
  };
}

// --- Saving to a folder ----------------------------------------------------------

/** Android's share sheet often has no "save to this phone"; the iOS one does. */
export const canSaveToFolder = Platform.OS === 'android';

/** Asks for a folder and copies the backup into it. Undefined when none was
 * chosen; throws when the copy failed. */
export async function saveToFolder(
  fileName: string
): Promise<SavedBackup | undefined> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    // The only way to leave the folder picker without a folder.
    return undefined;
  }
  const target = folder.createFile(fileName, 'application/zip');
  const source = openSource(new File(scratchDir(), fileName));
  try {
    const sink = openSink(target);
    try {
      for (let at = 0; at < source.size;) {
        const chunk = source.read(at, COPY_CHUNK);
        if (chunk.length === 0) break;
        sink.write(chunk);
        at += chunk.length;
        await pause();
      }
    } finally {
      sink.close();
    }
  } catch (error) {
    // Half a backup must not look like one.
    target.delete();
    throw error;
  } finally {
    source.close();
  }
  return { folder: folderName(folder.uri) };
}
