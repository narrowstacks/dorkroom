// The steps of a backup and of a restore (#533), over the interfaces in
// `ports.ts`, so that a failure at any step can be tested.
//
// A restore is all or nothing, in this order:
//   1. Note the photo files about to be made, then copy them from the archive.
//      Nothing uses them yet: closed here, the log is as it was, and
//      `cleanUpInterruptedRestore` deletes them on the next start.
//   2. Save the log as it is to the safety file, in the backup's own format.
//   3. Write the new log in one step (`journal.ts`).
//   4. Merge timer presets and favorites, and tidy up.
// On a full disk step 3 can stop half way with no room to go back either. The
// journal then finishes it at the next start, so everything it needs stays (the
// photos, the safety file, the note) and `cleanUpInterruptedRestore` does step 4.
// Undo puts the safety file's log back. Photos only the old log used are kept
// until then, or until the next restore, or for `UNDO_DAYS`.
import { strToU8 } from 'fflate';
import { COLLECTION_KEYS, perCollection } from '@/lib/film-log-collections';
import { storedSchemaVersion } from '@/lib/schema-version';
import {
  isJsonObject,
  isJsonText,
  isReadOnly,
  type JsonObject,
  type JsonValue,
  type RawCollection,
} from '@/lib/stored-collection';
import { compareAppVersions } from './app-version';
import {
  backupFileName,
  buildBackup,
  type BuiltBackup,
  DOCUMENT_ENTRY,
  type LogSnapshot,
  parseBackup,
  type ParsedBackup,
  type ParseFailure,
  PHOTO_FOLDER,
  photoNames,
  snapshotLog,
} from './backup-format';
import { crc32 } from './crc32';
import {
  commitLog,
  type ImportMode,
  type ImportPlan,
  mergeExtras,
  type PhoneState,
  planImport,
} from './import-plan';
import { inTurn } from './in-turn';
import { hasPendingCommit, settledReader } from './journal';
import type { BackupDevice, FileFolder, OpenSource } from './ports';
import {
  createZipWriter,
  extractEntry,
  looksLikeZip,
  readZipEntries,
  type StreamOptions,
  type ZipEntry,
  ZipError,
} from './zip';

/** Larger than any real log's JSON (a thousand full rolls are about 15 MB),
 * small enough to hold in memory. */
const MAX_DOCUMENT_BYTES = 64 * 1024 * 1024;
const MAX_PHOTO_BYTES = 256 * 1024 * 1024;
/** Left free on the phone, for the log itself and everything else. */
const SPARE_BYTES = 64 * 1024 * 1024;
export const UNDO_DAYS = 30;

export const SAFETY_FILE = 'before-last-restore.json';
export const PENDING_FILE = 'restore-in-progress.json';
const SCRATCH_DOCUMENT = 'film-log.json';

export type RunFailure =
  /** The film log was written by a newer app version. */
  | 'read-only'
  | 'no-space'
  /** The log changed while the photos were being copied. */
  | 'log-changed'
  | 'no-undo'
  /** Saved, but not finished: it finishes the next time the app opens. */
  | 'restore-unfinished'
  | 'undo-unfinished'
  /** An earlier restore or undo is still in that state. */
  | 'waiting';

export class BackupRunError extends Error {
  readonly failure: RunFailure;
  constructor(failure: RunFailure) {
    super(`Backup or restore refused: ${failure}`);
    this.name = 'BackupRunError';
    this.failure = failure;
  }
}

export interface RunOptions extends Pick<StreamOptions, 'signal' | 'pause'> {
  onProgress?: (progress: RunProgress) => void;
}

export interface RunProgress {
  photosDone: number;
  photosTotal: number;
  /** 0 to 1, by bytes. */
  fraction: number;
}

// --- Backing up ----------------------------------------------------------------

/** Throws when the log cannot be written to, saying which reason it is. */
function assertWritable(log: BackupDevice['log']): void {
  if (!isReadOnly(log)) return;
  throw new BackupRunError(hasPendingCommit(log) ? 'waiting' : 'read-only');
}

export function readPhone(device: BackupDevice): PhoneState {
  return {
    log: snapshotLog(settledReader(device.log)),
    timerPresets: device.timerPresets.read(),
    favoriteToolIds: device.favorites.read(),
    photoFiles: device.photos.list(),
  };
}

function build(
  device: BackupDevice,
  phone: PhoneState,
  includePhotos: boolean
): BuiltBackup {
  return buildBackup({
    ...phone,
    includePhotos,
    schemaVersion: storedSchemaVersion(settledReader(device.log)),
    appVersion: device.appVersion,
    createdAt: device.now().toISOString(),
  });
}

/** Closes what it opened, whatever happens in between. */
async function using<R extends { close(): void }, T>(
  resource: R,
  work: (resource: R) => Promise<T>
): Promise<T> {
  try {
    return await work(resource);
  } finally {
    resource.close();
  }
}

export interface BackupFile {
  /** In the device's scratch folder. */
  fileName: string;
  bytes: number;
  photos: number;
  missingPhotos: number;
}

/** Writes the backup archive to the scratch folder. Earlier files there are
 * removed first. Throws `no-space`, an abort, or the file error. */
export async function runBackup(
  device: BackupDevice,
  includePhotos: boolean,
  { signal, pause, onProgress }: RunOptions = {}
): Promise<BackupFile> {
  const { scratch } = device;
  const built = build(device, readPhone(device), includePhotos);
  for (const name of scratch.list().keys()) scratch.remove(name);
  if (device.freeBytes() < built.photoBytes + SPARE_BYTES) {
    throw new BackupRunError('no-space');
  }
  const fileName = backupFileName(device.now());
  const sink = scratch.create(fileName);
  let bytesDone = 0;
  let photosDone = 0;
  const report = (): void =>
    onProgress?.({
      photosDone,
      photosTotal: built.photos.length,
      fraction: built.photoBytes > 0 ? bytesDone / built.photoBytes : 1,
    });
  try {
    const zip = createZipWriter(sink, device.now());
    await scratch.writeText(SCRATCH_DOCUMENT, JSON.stringify(built.document));
    await using(scratch.open(SCRATCH_DOCUMENT), (source) =>
      zip.add(DOCUMENT_ENTRY, source, { signal, pause })
    );
    scratch.remove(SCRATCH_DOCUMENT);
    report();
    await inTurn(built.photos.values(), async (photo) => {
      await using(device.photos.open(photo.name), (source) =>
        zip.add(`${PHOTO_FOLDER}${photo.name}`, source, {
          signal,
          pause,
          onBytes: (count) => {
            bytesDone += count;
            report();
          },
        })
      );
      photosDone += 1;
      report();
    });
    zip.finish();
    sink.close();
  } catch (error) {
    sink.close();
    scratch.remove(fileName);
    scratch.remove(SCRATCH_DOCUMENT);
    throw error;
  }
  return {
    fileName,
    bytes: scratch.list().get(fileName) ?? 0,
    photos: built.photos.length,
    missingPhotos: built.missingPhotos,
  };
}

// --- Opening a backup -------------------------------------------------------------

export type OpenFailure = ParseFailure | 'too-large';

export interface OpenedBackup {
  backup: ParsedBackup;
  /** The archive's photos by file name; empty for a JSON file. */
  photos: ReadonlyMap<string, ZipEntry>;
  /** Made by a newer app version whose data this one can still read. */
  fromNewerApp: boolean;
}

export type OpenResult =
  { ok: true; opened: OpenedBackup } | { ok: false; reason: OpenFailure };

const failed = (reason: OpenFailure): OpenResult => ({ ok: false, reason });

/** The log's JSON in the archive, and its photos. An archive that a computer
 * unpacked and zipped again has them in a folder of their own. */
function findEntries(entries: readonly ZipEntry[]) {
  const depth = (entry: ZipEntry) => entry.name.split('/').length;
  let document: ZipEntry | undefined;
  for (const entry of entries) {
    const isDocument =
      entry.name === DOCUMENT_ENTRY ||
      entry.name.endsWith(`/${DOCUMENT_ENTRY}`);
    if (!isDocument || entry.name.startsWith('__MACOSX/')) continue;
    if (!document || depth(entry) < depth(document)) document = entry;
  }
  const photos = new Map<string, ZipEntry>();
  if (!document) return { document, photos };
  const folder = `${document.name.slice(0, -DOCUMENT_ENTRY.length)}${PHOTO_FOLDER}`;
  for (const entry of entries) {
    if (!entry.name.startsWith(folder) || entry.size > MAX_PHOTO_BYTES)
      continue;
    const name = entry.name.slice(folder.length);
    if (name !== '' && !name.includes('/') && !photos.has(name)) {
      photos.set(name, entry);
    }
  }
  return { document, photos };
}

/**
 * Reads a picked file: a backup archive, its JSON alone, or the text an
 * earlier app version exported. `readText` reads the whole file as text.
 * Writes nothing but a temporary file. Throws only when the phone cannot read
 * or hold the file.
 */
export async function openBackup(
  file: OpenSource,
  readText: () => Promise<string>,
  device: Pick<BackupDevice, 'scratch' | 'appVersion'>,
  options: Pick<StreamOptions, 'signal' | 'pause'> = {}
): Promise<OpenResult> {
  const { scratch } = device;
  let text: string;
  let photos: ReadonlyMap<string, ZipEntry> = new Map();
  if (looksLikeZip(file)) {
    try {
      const found = findEntries(readZipEntries(file));
      const { document } = found;
      if (!document) return failed('not-backup');
      if (document.size > MAX_DOCUMENT_BYTES) return failed('too-large');
      photos = found.photos;
      scratch.remove(SCRATCH_DOCUMENT);
      await using(scratch.create(SCRATCH_DOCUMENT), (sink) =>
        extractEntry(file, document, sink, options)
      );
      text = await scratch.readText(SCRATCH_DOCUMENT);
    } catch (error) {
      if (!(error instanceof ZipError)) throw error;
      return failed(error.failure === 'too-large' ? 'too-large' : 'damaged');
    } finally {
      scratch.remove(SCRATCH_DOCUMENT);
    }
  } else {
    if (file.size > MAX_DOCUMENT_BYTES) return failed('too-large');
    try {
      text = await readText();
    } catch {
      // Not text at all: a photo, say.
      return failed('not-backup');
    }
  }
  const parsed = parseBackup(text);
  if (!parsed.ok) return parsed;
  const { backup } = parsed;
  return {
    ok: true,
    opened: {
      backup,
      photos,
      fromNewerApp:
        backup.unknownCollections.length > 0 ||
        (backup.appVersion !== undefined &&
          compareAppVersions(backup.appVersion, device.appVersion) > 0),
    },
  };
}

/** What restoring this backup would do to this phone now. */
export function planRestore(
  opened: OpenedBackup,
  mode: ImportMode,
  phone: PhoneState
): ImportPlan {
  return planImport({
    backup: opened.backup,
    phone,
    mode,
    archivePhotos: new Map(
      [...opened.photos].map(([name, entry]) => [name, entry.size])
    ),
  });
}

// --- Restoring ---------------------------------------------------------------------

/** What Undo needs beside the old log, kept in the safety file. */
interface UndoNotes {
  takenAt: string;
  mode: ImportMode;
  /** Checksum of the state before and after, to notice later changes. */
  before: number;
  after: number;
  /** Photo files the restore made. */
  created: string[];
  /** Photo files only the old log uses. */
  dropped: string[];
}

type RestoredState = Pick<
  PhoneState,
  'log' | 'timerPresets' | 'favoriteToolIds'
>;

const stateText = (state: RestoredState): string =>
  JSON.stringify([state.log, state.timerPresets, state.favoriteToolIds]);

const checksum = (state: RestoredState): number =>
  crc32(strToU8(stateText(state)));

const readState = (device: BackupDevice): RestoredState => ({
  log: snapshotLog(device.log),
  timerPresets: device.timerPresets.read(),
  favoriteToolIds: device.favorites.read(),
});

/** Every photo name the stored log may still need: its frames', and any name
 * inside a record it could not read. */
function photosInUse(...logs: readonly LogSnapshot[]) {
  const names = new Set(logs.flatMap((log) => photoNames(log.rolls.records)));
  const unreadable = logs.flatMap((log) => log.rolls.quarantine).join('\n');
  return (name: string): boolean =>
    names.has(name) || unreadable.includes(name);
}

/** Deletes the listed photo files that no given log uses. */
function removeUnused(
  photos: FileFolder,
  names: readonly string[],
  ...logs: readonly LogSnapshot[]
): void {
  const inUse = photosInUse(...logs);
  for (const name of names) {
    if (!inUse(name)) photos.remove(name);
  }
}

export interface RestoreResult {
  /** What was written. Planned again when the restore starts, so it also
   * covers a frame logged since the summary was shown. */
  plan: ImportPlan;
  /** Photos that were damaged in the archive. */
  damagedPhotos: number;
  /** The log was restored, but the timer presets or favorites were not. */
  extrasFailed: boolean;
}

const logChecksum = (log: LogSnapshot): number =>
  crc32(strToU8(JSON.stringify(log)));

/** Restores an opened backup. Throws with the log untouched: a
 * `BackupRunError`, an abort, or a file or storage error. The exception is the
 * failure `restore-unfinished`: the next start completes that restore. */
export async function runRestore(
  opened: OpenedBackup,
  file: OpenSource,
  mode: ImportMode,
  device: BackupDevice,
  { signal, pause, onProgress }: RunOptions = {}
): Promise<RestoreResult> {
  const { log, photos, safety } = device;
  assertWritable(log);
  await cleanUpInterruptedRestore(device);
  const phone = readPhone(device);
  const plan = planRestore(opened, mode, phone);
  if (!plan.hasChanges) return { plan, damagedPhotos: 0, extrasFailed: false };
  const { bytes } = plan.summary.photos;
  if (device.freeBytes() < bytes + SPARE_BYTES) {
    throw new BackupRunError('no-space');
  }

  const startText = stateText(phone);
  const before = checksum(phone);
  const created = plan.photos.map((photo) => photo.to);
  const earlier = await readSafety(safety);
  let damagedPhotos = 0;
  let safetyWritten = false;
  const assertUnchanged = (): void => {
    if (stateText(readState(device)) !== startText) {
      throw new BackupRunError('log-changed');
    }
  };
  await safety.writeText(
    PENDING_FILE,
    JSON.stringify({
      created,
      before,
      // For a restore that the next start has to finish.
      logBefore: logChecksum(phone.log),
      logAfter: logChecksum(plan.next),
      timerPresets: plan.timerPresets.records,
      timerPresetsQuarantine: plan.timerPresets.quarantine,
      favoriteToolIds: plan.favoriteToolIds,
    })
  );
  try {
    damagedPhotos = await copyPhotos(opened, file, plan, photos, {
      signal,
      pause,
      onProgress,
    });
    assertUnchanged();
    const undo: UndoNotes = {
      takenAt: device.now().toISOString(),
      mode,
      before,
      after: checksum({
        log: plan.next,
        timerPresets: plan.timerPresets,
        favoriteToolIds: plan.favoriteToolIds,
      }),
      created,
      // The last restore's leftovers too, so they are deleted some day even if
      // the app is closed before that happens below.
      dropped: [
        ...new Set([...plan.droppedPhotos, ...(earlier?.undo.dropped ?? [])]),
      ],
    };
    const { document } = build(device, phone, false);
    safetyWritten = true;
    await safety.writeText(SAFETY_FILE, JSON.stringify({ ...document, undo }));
    // Nothing else can run between this check and the commit.
    assertUnchanged();
    commitLog(log, plan.next);
  } catch (error) {
    if (hasPendingCommit(log)) {
      throw new BackupRunError('restore-unfinished');
    }
    for (const name of created) photos.remove(name);
    if (safetyWritten) {
      if (earlier) {
        await safety
          .writeText(SAFETY_FILE, earlier.text)
          .catch(() => safety.remove(SAFETY_FILE));
      } else {
        safety.remove(SAFETY_FILE);
      }
    }
    safety.remove(PENDING_FILE);
    throw error;
  }

  let extrasFailed = false;
  try {
    device.timerPresets.write(plan.timerPresets);
    device.favorites.write(plan.favoriteToolIds);
  } catch {
    extrasFailed = true;
  }
  if (earlier) removeUnused(photos, earlier.undo.dropped, plan.next, phone.log);
  safety.remove(PENDING_FILE);
  return { plan, damagedPhotos, extrasFailed };
}

/** Copies the planned photos out of the archive. A damaged one is left out and
 * counted; any other error is thrown. */
async function copyPhotos(
  opened: OpenedBackup,
  file: OpenSource,
  plan: ImportPlan,
  photos: FileFolder,
  { signal, pause, onProgress }: RunOptions
): Promise<number> {
  const total = plan.photos.reduce(
    (sum, photo) => sum + (opened.photos.get(photo.from)?.compressedSize ?? 0),
    0
  );
  let bytesDone = 0;
  let photosDone = 0;
  let damaged = 0;
  const report = (): void =>
    onProgress?.({
      photosDone,
      photosTotal: plan.photos.length,
      fraction: total > 0 ? Math.min(1, bytesDone / total) : 1,
    });
  await inTurn(plan.photos.values(), async ({ from, to }) => {
    const entry = opened.photos.get(from);
    if (!entry) return;
    try {
      await using(photos.create(to), (sink) =>
        extractEntry(file, entry, sink, {
          signal,
          pause,
          onBytes: (count) => {
            bytesDone += count;
            report();
          },
        })
      );
    } catch (error) {
      photos.remove(to);
      if (!(error instanceof ZipError)) throw error;
      damaged += 1;
    }
    photosDone += 1;
    report();
  });
  return damaged;
}

// --- Undo and tidying up -----------------------------------------------------------

interface SafetyCopy {
  text: string;
  state: RestoredState;
  undo: UndoNotes;
}

const textsIn = (value: JsonValue | undefined): string[] =>
  Array.isArray(value) ? value.filter(isJsonText) : [];

const collectionFrom = (
  records: JsonValue | undefined,
  quarantine: JsonValue | undefined
): RawCollection => ({
  records: Array.isArray(records) ? records.filter(isJsonObject) : [],
  quarantine: textsIn(quarantine),
});

/** Reads the safety file as written, not through `parseBackup`: what the log
 * held goes back exactly. */
async function readSafety(safety: FileFolder): Promise<SafetyCopy | undefined> {
  if (!safety.list().has(SAFETY_FILE)) return undefined;
  let text: string;
  let json: JsonValue;
  try {
    text = await safety.readText(SAFETY_FILE);
    json = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isJsonObject(json)) return undefined;
  const { collections, quarantine, undo } = json;
  if (
    collections === undefined ||
    !isJsonObject(collections) ||
    quarantine === undefined ||
    !isJsonObject(quarantine) ||
    undo === undefined ||
    !isJsonObject(undo) ||
    !isJsonText(undo.takenAt)
  ) {
    return undefined;
  }
  return {
    text,
    state: {
      log: perCollection((key) =>
        collectionFrom(collections[key], quarantine[key])
      ),
      timerPresets: collectionFrom(
        json.timerPresets,
        json.timerPresetsQuarantine
      ),
      favoriteToolIds: textsIn(json.favoriteToolIds),
    },
    undo: {
      takenAt: undo.takenAt,
      mode: undo.mode === 'replace' ? 'replace' : 'merge',
      before: Number(undo.before),
      after: Number(undo.after),
      created: textsIn(undo.created),
      dropped: textsIn(undo.dropped),
    },
  };
}

export interface UndoInfo {
  /** ISO instant of the restore. */
  takenAt: string;
  mode: ImportMode;
  rolls: number;
  /** The log, timer presets or favorites changed since: undoing loses that. */
  changedSince: boolean;
}

/** The restore that can be undone, if any. Past `UNDO_DAYS`, forgets it and
 * deletes the photos kept for it. */
export async function getUndo(
  device: BackupDevice
): Promise<UndoInfo | undefined> {
  // A newer version's log: which photos it uses is not for this one to judge.
  if (isReadOnly(device.log)) return undefined;
  const copy = await readSafety(device.safety);
  if (!copy) return undefined;
  const { undo, state } = copy;
  const age = device.now().getTime() - Date.parse(undo.takenAt);
  if (!(age < UNDO_DAYS * 24 * 60 * 60 * 1000)) {
    removeUnused(device.photos, undo.dropped, snapshotLog(device.log));
    device.safety.remove(SAFETY_FILE);
    return undefined;
  }
  return {
    takenAt: undo.takenAt,
    mode: undo.mode,
    rolls: state.log.rolls.records.length,
    changedSince: checksum(readState(device)) !== undo.after,
  };
}

/** The log Undo leaves: the one from before the restore. */
const logBefore = (copy: SafetyCopy, now: LogSnapshot): LogSnapshot =>
  perCollection((key) => ({
    records: copy.state.log[key].records,
    // Unreadable records are only ever added to, here as everywhere.
    quarantine: [
      ...new Set([...copy.state.log[key].quarantine, ...now[key].quarantine]),
    ],
  }));

/** Puts the log back as it was before the last restore. Throws with the log
 * untouched, except for the failure `undo-unfinished`: the next start completes
 * that undo. */
export async function undoRestore(device: BackupDevice): Promise<void> {
  const { log, safety } = device;
  assertWritable(log);
  const copy = await readSafety(safety);
  if (!copy) throw new BackupRunError('no-undo');
  // For an undo that the next start has to finish.
  const photosNow = photoNames(snapshotLog(log).rolls.records);
  await safety.writeText(
    PENDING_FILE,
    JSON.stringify({ undo: true, photos: photosNow })
  );
  const now = snapshotLog(log);
  try {
    commitLog(log, logBefore(copy, now));
  } catch (error) {
    if (hasPendingCommit(log)) {
      throw new BackupRunError('undo-unfinished');
    }
    safety.remove(PENDING_FILE);
    throw error;
  }
  finishUndo(device, copy, photoNames(now.rolls.records));
}

/** What is left to undo once the log itself is back. */
function finishUndo(
  device: BackupDevice,
  { state, undo }: SafetyCopy,
  photosInLog: readonly string[]
): void {
  const { safety } = device;
  device.timerPresets.write(state.timerPresets);
  device.favorites.write([...state.favoriteToolIds]);
  // The restored photos go, and so do those of frames added since.
  removeUnused(
    device.photos,
    [...undo.created, ...photosInLog],
    snapshotLog(device.log)
  );
  safety.remove(SAFETY_FILE);
  safety.remove(PENDING_FILE);
}

/** Finishes or clears up after a restore or an undo the app was closed in, or
 * that had no room to finish. Cheap when there is nothing to do; runs at app
 * start and before a restore. Throws, to be tried again at the next start, when
 * the timer presets or favorites cannot be written. */
export async function cleanUpInterruptedRestore(
  device: BackupDevice
): Promise<void> {
  const { safety, photos, log } = device;
  if (isReadOnly(log) || !safety.list().has(PENDING_FILE)) return;
  let pending: JsonValue = null;
  try {
    pending = JSON.parse(await safety.readText(PENDING_FILE));
  } catch {
    // Unreadable: it was being written, so no photo had been copied yet.
  }
  if (isJsonObject(pending)) {
    const copy = await readSafety(safety);
    const state = readState(device);
    if (pending.undo === true) {
      const undone =
        copy !== undefined &&
        JSON.stringify(logBefore(copy, state.log)) ===
          JSON.stringify(state.log);
      if (undone) finishUndo(device, copy, textsIn(pending.photos));
    } else {
      removeUnused(photos, textsIn(pending.created), state.log);
      if (copy && copy.undo.before === checksum(state)) {
        // The log is as it was before that restore, so there is nothing to undo.
        removeUnused(photos, copy.undo.dropped, state.log);
        safety.remove(SAFETY_FILE);
      } else if (
        pending.logAfter !== pending.logBefore &&
        pending.logAfter === logChecksum(state.log)
      ) {
        finishExtras(device, pending);
      }
    }
  }
  safety.remove(PENDING_FILE);
}

/** Adds the timer presets and favorites of a restore that the last run of the
 * app did not get to. */
function finishExtras(device: BackupDevice, pending: JsonObject): void {
  const extras = mergeExtras(
    {
      timerPresets: collectionFrom(
        pending.timerPresets,
        pending.timerPresetsQuarantine
      ),
      favoriteToolIds: textsIn(pending.favoriteToolIds),
    },
    readState(device)
  );
  device.timerPresets.write(extras.timerPresets);
  device.favorites.write(extras.favoriteToolIds);
}

/** Whether there is anything worth backing up. */
export const isEmptyLog = (log: LogSnapshot): boolean =>
  COLLECTION_KEYS.every(
    (key) => log[key].records.length === 0 && log[key].quarantine.length === 0
  );
