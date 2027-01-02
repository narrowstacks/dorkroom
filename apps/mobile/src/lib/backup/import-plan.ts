// What restoring a backup will do, worked out before anything is written
// (#533). Pure, except `commitLog`, which writes the plan to the store it is
// given.
//
//   planImport({ backup, phone, archivePhotos, mode }) -> ImportPlan
//     `backup` comes from `parseBackup`. `phone` is what is on this phone now:
//     { log: snapshotLog(store), timerPresets, favoriteToolIds, photoFiles }.
//     `archivePhotos` is the name and size of each file under the archive's
//     `photos/` (empty for a JSON file). `mode` is 'merge' or 'replace'.
//     The plan holds the log after the restore (`next`), the photos to copy
//     first (`photos`), and the counts for the summary screen.
//   commitLog(store, next)
//     Writes `next` to the film log store, all of it or none (`journal.ts`).
//     Throws on a read-only store and when it cannot write.
//
// Rules:
// - Merge never removes a record. One that is only in the backup is added at
//   the end, so the roll the Meter logs to does not change. The same id with the
//   same content is left alone. The same id with different content keeps the
//   newer `updatedAt`; records without one (cameras, lenses, your own films,
//   brands and mounts) keep the phone's.
// - Replace makes the log what the backup holds. Timer presets and favorites
//   are merged in both modes.
// - Any number of rolls can be "in camera" at once, in one camera too: that is
//   how the store works. A merge keeps both, and `sharedCameras` counts the
//   cameras where that is new, for the summary to say.
// - A photo never overwrites a file. It takes a free name when its own is
//   taken or not a plain file name, and its frame points at the new name.
import type { z } from 'zod';
import { sameName } from '@/lib/catalog-search';
import { knownMount } from '@/lib/custom-gear';
import { addFavorite } from '@/lib/favorites';
import {
  COLLECTION_KEYS,
  type PerCollection,
  perCollection,
  SCHEMAS,
} from '@/lib/film-log-collections';
import {
  CURRENT_SCHEMA_VERSION,
  SCHEMA_VERSION_KEY,
} from '@/lib/schema-version';
import {
  isJsonObject,
  isJsonText,
  type JsonObject,
  type JsonValue,
  quarantineKey,
  type RawCollection,
} from '@/lib/stored-collection';
import { timerPresetSchema } from '@/lib/timer/presets';
import {
  isSafePhotoName,
  type LogSnapshot,
  type ParsedBackup,
  photoNames,
  photoOf,
  shotsOf,
} from './backup-format';
import { crc32 } from './crc32';
import { commitTogether, type JournaledStore } from './journal';

export type ImportMode = 'merge' | 'replace';

export interface PhoneState {
  log: LogSnapshot;
  timerPresets: RawCollection;
  favoriteToolIds: readonly string[];
  /** The photo folder: file name to size in bytes. */
  photoFiles: ReadonlyMap<string, number>;
}

export interface ImportInput {
  backup: ParsedBackup;
  phone: PhoneState;
  /** Files under the archive's `photos/`: name to size in bytes. */
  archivePhotos: ReadonlyMap<string, number>;
  mode: ImportMode;
}

export interface CollectionCounts {
  /** Readable records in the backup. */
  inBackup: number;
  /** Only in the backup: will be added. */
  added: number;
  /** Already on the phone, the same. */
  same: number;
  /** On both, different: the backup's is newer and will replace the phone's. */
  updated: number;
  /** On both, different: the phone's stays. */
  keptPhone: number;
  /** Could not be read, so skipped. */
  damaged: number;
}

export interface ImportSummary {
  collections: PerCollection<CollectionCounts>;
  timerPresets: CollectionCounts;
  favoritesAdded: number;
  frames: {
    inBackup: number;
    /** In rolls that will be added. */
    added: number;
  };
  photos: {
    /** Frames in the backup that have a photo. */
    inBackup: number;
    toCopy: number;
    bytes: number;
    /** Neither in the backup file nor on the phone. */
    missing: number;
  };
  /** Replace only: what is on the phone and not in the backup. */
  removed: { rolls: number; frames: number };
  /** Cameras that will hold more than one roll marked In camera, and do not
   * now. */
  sharedCameras: number;
}

export interface PhotoCopy {
  /** The name under the archive's `photos/`. */
  from: string;
  /** The name to give it in the photo folder; free when planned. */
  to: string;
  size: number;
}

export interface ImportPlan {
  mode: ImportMode;
  next: LogSnapshot;
  photos: PhotoCopy[];
  timerPresets: RawCollection;
  favoriteToolIds: string[];
  summary: ImportSummary;
  /** Photos the phone's rolls use now and will not after. */
  droppedPhotos: string[];
  /** False when everything is here already: there is nothing to write. */
  hasChanges: boolean;
}

// --- Comparing ---------------------------------------------------------------

/** JSON with keys in a fixed order and empty values left out, so two records
 * that mean the same read the same. */
function canonical(value: JsonValue): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (!isJsonObject(value)) return JSON.stringify(value);
  const fields = Object.keys(value)
    .sort()
    .flatMap((key) => {
      const field = value[key];
      return field === undefined || field === null
        ? []
        : [`${JSON.stringify(key)}:${canonical(field)}`];
    });
  return `{${fields.join(',')}}`;
}

type RecordSchema = z.ZodType<JsonObject | object>;

/** What a record means to this app: parsed, without the photo file names,
 * which differ when a restore had to rename a file. */
function meaning(schema: RecordSchema, record: JsonObject): string {
  const parsed: JsonValue = JSON.parse(JSON.stringify(schema.parse(record)));
  if (isJsonObject(parsed)) {
    for (const shot of shotsOf(parsed)) {
      const photo = photoOf(shot);
      if (photo) delete photo.fileName;
    }
  }
  return canonical(parsed);
}

/** When a record last changed, or -Infinity when it does not say. */
function changedAt(record: JsonObject): number {
  const at = isJsonText(record.updatedAt) ? Date.parse(record.updatedAt) : NaN;
  return Number.isNaN(at) ? -Infinity : at;
}

/** The same photo, whatever its file is called. */
function samePhoto(a: JsonObject, b: JsonObject): boolean {
  return (
    a.capturedAt === b.capturedAt &&
    a.width === b.width &&
    a.height === b.height &&
    a.source === b.source
  );
}

// --- Photos ------------------------------------------------------------------

/** Hands out photo file names nothing else uses, and collects the copies. */
class PhotoAssigner {
  readonly copies: PhotoCopy[] = [];
  missing = 0;
  private readonly taken: Set<string>;
  private readonly onPhone: ReadonlyMap<string, number>;
  private readonly inArchive: ReadonlyMap<string, number>;

  constructor(phone: PhoneState, inArchive: ReadonlyMap<string, number>) {
    this.onPhone = phone.photoFiles;
    this.inArchive = inArchive;
    // Lower case, so two names never meet on a file system that ignores case.
    this.taken = new Set(
      [...phone.photoFiles.keys(), ...photoNames(phone.log.rolls.records)].map(
        (name) => name.toLowerCase()
      )
    );
  }

  private freeName(wanted: string, owner: string): string {
    let name = wanted;
    for (
      let n = 0;
      !isSafePhotoName(name) || this.taken.has(name.toLowerCase());
      n += 1
    ) {
      // `charCodeAt` bytes are enough to tell names apart; any clash is
      // settled by the counter.
      const text = `${owner}/${wanted}/${n}`;
      const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);
      name = `restored-${crc32(bytes).toString(36)}-${n}.jpg`;
    }
    this.taken.add(name.toLowerCase());
    return name;
  }

  /** Plans the copy when the archive has the file; counts it missing if not. */
  private copy(from: string, to: string): void {
    const size = this.inArchive.get(from);
    if (size === undefined) this.missing += 1;
    else this.copies.push({ from, to, size });
  }

  /** The backup's roll as it will be stored: every photo on a name of its
   * own. Frames whose photo the phone has already keep the phone's file. */
  place(roll: JsonObject, phoneRoll: JsonObject | undefined): JsonObject {
    const shots = shotsOf(roll);
    if (!shots.some(photoOf)) return roll;
    return {
      ...roll,
      shots: shots.map((shot) => {
        const photo = photoOf(shot);
        if (!photo) return shot;
        const from = String(photo.fileName);
        const mine = phonePhoto(phoneRoll, shot.id, photo);
        if (mine !== undefined && isSafePhotoName(mine)) {
          if (!this.onPhone.has(mine)) this.copy(from, mine);
          return { ...shot, photo: { ...photo, fileName: mine } };
        }
        const to = this.freeName(from, `${String(roll.id)}/${String(shot.id)}`);
        this.copy(from, to);
        return { ...shot, photo: { ...photo, fileName: to } };
      }),
    };
  }

  /** For a roll that stays as the phone has it: brings back files the phone
   * has lost (the log was restored earlier without its photos). */
  heal(roll: JsonObject, phoneRoll: JsonObject): void {
    for (const shot of shotsOf(roll)) {
      const photo = photoOf(shot);
      if (!photo) continue;
      const mine = phonePhoto(phoneRoll, shot.id, photo);
      if (mine === undefined || !isSafePhotoName(mine)) continue;
      if (!this.onPhone.has(mine)) this.copy(String(photo.fileName), mine);
    }
  }
}

/** The file name the phone's copy of this frame gives the same photo. */
function phonePhoto(
  phoneRoll: JsonObject | undefined,
  shotId: JsonValue | undefined,
  photo: JsonObject
): string | undefined {
  if (!phoneRoll) return undefined;
  const shot = shotsOf(phoneRoll).find((other) => other.id === shotId);
  const mine = shot && photoOf(shot);
  return mine && samePhoto(mine, photo) && isJsonText(mine.fileName)
    ? mine.fileName
    : undefined;
}

// --- Merging -----------------------------------------------------------------

interface MergeHooks {
  /** The backup's record as it will be stored. */
  place?: (record: JsonObject, mine: JsonObject | undefined) => JsonObject;
  /** The phone's record stays. */
  keep?: (record: JsonObject, mine: JsonObject) => void;
  /** Already here under another id. */
  isHere?: (record: JsonObject) => boolean;
}

interface Merged {
  records: JsonObject[];
  added: JsonObject[];
  counts: CollectionCounts;
}

function mergeRecords(
  theirs: readonly JsonObject[],
  mine: readonly JsonObject[],
  schema: RecordSchema,
  damaged: number,
  { place = (record) => record, keep, isHere }: MergeHooks = {}
): Merged {
  const counts: CollectionCounts = {
    inBackup: theirs.length,
    added: 0,
    same: 0,
    updated: 0,
    keptPhone: 0,
    damaged,
  };
  const byId = new Map<JsonValue | undefined, JsonObject>();
  for (const record of mine) {
    if (!byId.has(record.id)) byId.set(record.id, record);
  }
  const replaced = new Map<JsonObject, JsonObject>();
  const added: JsonObject[] = [];
  for (const record of theirs) {
    const phone = byId.get(record.id);
    if (!phone) {
      if (isHere?.(record)) {
        counts.same += 1;
        continue;
      }
      counts.added += 1;
      added.push(place(record, undefined));
    } else if (meaning(schema, record) === meaning(schema, phone)) {
      counts.same += 1;
      keep?.(record, phone);
    } else if (changedAt(record) > changedAt(phone)) {
      counts.updated += 1;
      replaced.set(phone, place(record, phone));
    } else {
      counts.keptPhone += 1;
      keep?.(record, phone);
    }
  }
  return {
    records: [
      ...mine.map((record) => replaced.get(record) ?? record),
      ...added,
    ],
    added,
    counts,
  };
}

const nameOf = (record: JsonObject): string =>
  isJsonText(record.name) ? record.name : '';

/** The ids of the backup's own mounts that this phone knows by another id
 * (built in, or added here under the same name), mapped to the phone's. */
function knownMountIds(
  backup: ParsedBackup,
  phone: PhoneState
): Map<JsonValue | undefined, string> {
  const phoneMounts = phone.log.customMounts.records;
  const phoneIds = new Set(phoneMounts.map((mount) => mount.id));
  const named = phoneMounts.map((mount) => ({
    id: String(mount.id),
    name: nameOf(mount),
  }));
  const known = new Map<JsonValue | undefined, string>();
  for (const mount of backup.records.customMounts) {
    if (phoneIds.has(mount.id)) continue;
    const id = knownMount(nameOf(mount), named);
    if (id !== undefined) known.set(mount.id, id);
  }
  return known;
}

const union = (...lists: readonly (readonly string[])[]): string[] => [
  ...new Set(lists.flat()),
];

const frameCount = (rolls: readonly JsonObject[]): number =>
  rolls.reduce((sum, roll) => sum + shotsOf(roll).length, 0);

/** The cameras with more than one roll marked In camera. */
function sharedCameraIds(
  rolls: readonly JsonObject[]
): Set<JsonValue | undefined> {
  const seen = new Set<JsonValue | undefined>();
  const shared = new Set<JsonValue | undefined>();
  for (const roll of rolls) {
    if (roll.status !== 'active') continue;
    if (seen.has(roll.cameraId)) shared.add(roll.cameraId);
    seen.add(roll.cameraId);
  }
  return shared;
}

const sameContent = (a: RawCollection, b: RawCollection): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

export function planImport({
  backup,
  phone,
  archivePhotos,
  mode,
}: ImportInput): ImportPlan {
  const assigner = new PhotoAssigner(phone, archivePhotos);
  const mine = perCollection((key) => phone.log[key].records);
  const mountIds =
    mode === 'merge'
      ? knownMountIds(backup, phone)
      : new Map<JsonValue | undefined, string>();
  const withKnownMount = (record: JsonObject): JsonObject => {
    const id = mountIds.get(record.mountId);
    return id === undefined ? record : { ...record, mountId: id };
  };
  const hooks: Partial<PerCollection<MergeHooks>> = {
    rolls: {
      place: (roll, phoneRoll) => assigner.place(roll, phoneRoll),
      keep: (roll, phoneRoll) => assigner.heal(roll, phoneRoll),
    },
    customMounts: { isHere: (mount) => mountIds.has(mount.id) },
    // A camera stores its brand as text, so a brand here under the same name
    // needs no second entry.
    customBrands: {
      isHere: (brand) =>
        mine.customBrands.some((other) =>
          sameName(nameOf(other), nameOf(brand))
        ),
    },
  };
  const theirs = perCollection((key) =>
    key === 'cameras' || key === 'lenses'
      ? backup.records[key].map(withKnownMount)
      : backup.records[key]
  );
  // Replace is counted against the phone too, for the summary, but stores the
  // backup's own list.
  const merged = perCollection((key) =>
    mergeRecords(
      theirs[key],
      mode === 'merge' ? mine[key] : [],
      SCHEMAS[key],
      backup.damaged[key].length,
      mode === 'merge'
        ? hooks[key]
        : key === 'rolls'
          ? {
              place: (roll) =>
                assigner.place(
                  roll,
                  mine.rolls.find((other) => other.id === roll.id)
                ),
            }
          : undefined
    )
  );
  const next: LogSnapshot = perCollection((key) => ({
    records: merged[key].records,
    quarantine: union(
      phone.log[key].quarantine,
      backup.quarantine[key],
      backup.damaged[key]
    ),
  }));

  const presets = mergeRecords(
    backup.timerPresets.records,
    phone.timerPresets.records,
    timerPresetSchema,
    backup.damagedPresets
  );
  const timerPresets: RawCollection = {
    records: presets.records,
    quarantine: union(
      phone.timerPresets.quarantine,
      backup.timerPresets.quarantine
    ),
  };
  const favoriteToolIds = backup.favoriteToolIds.reduce<string[]>(
    (list, id) => addFavorite(list, id),
    [...phone.favoriteToolIds]
  );

  const nextIds = new Set(next.rolls.records.map((roll) => roll.id));
  const removed = mine.rolls.filter((roll) => !nextIds.has(roll.id));
  const sharedBefore = sharedCameraIds(mine.rolls);
  const stillUsed = new Set(photoNames(next.rolls.records));
  const bytes = assigner.copies.reduce((sum, photo) => sum + photo.size, 0);

  return {
    mode,
    next,
    photos: assigner.copies,
    timerPresets,
    favoriteToolIds,
    summary: {
      collections: perCollection((key) => merged[key].counts),
      timerPresets: presets.counts,
      favoritesAdded: favoriteToolIds.length - phone.favoriteToolIds.length,
      frames: {
        inBackup: frameCount(backup.records.rolls),
        added: frameCount(merged.rolls.added),
      },
      photos: {
        inBackup: photoNames(backup.records.rolls).length,
        toCopy: assigner.copies.length,
        bytes,
        missing: assigner.missing,
      },
      removed: { rolls: removed.length, frames: frameCount(removed) },
      sharedCameras: [...sharedCameraIds(next.rolls.records)].filter(
        (id) => !sharedBefore.has(id)
      ).length,
    },
    droppedPhotos: union(
      photoNames(mine.rolls).filter((name) => !stillUsed.has(name))
    ),
    hasChanges:
      assigner.copies.length > 0 ||
      favoriteToolIds.length !== phone.favoriteToolIds.length ||
      !sameContent(timerPresets, phone.timerPresets) ||
      COLLECTION_KEYS.some((key) => !sameContent(next[key], phone.log[key])),
  };
}

// --- Writing -----------------------------------------------------------------

/** What a snapshot is in the store, key by key. */
function storedValues(next: LogSnapshot): Record<string, string> {
  const values = new Map<string, string>();
  for (const key of COLLECTION_KEYS) {
    const { records, quarantine } = next[key];
    values.set(key, JSON.stringify(records));
    if (quarantine.length > 0) {
      values.set(quarantineKey(key), JSON.stringify(quarantine));
    }
  }
  values.set(SCHEMA_VERSION_KEY, String(CURRENT_SCHEMA_VERSION));
  return Object.fromEntries(values);
}

/** Makes the stored film log exactly `next`, in one step: see `journal.ts`. */
export function commitLog(store: JournaledStore, next: LogSnapshot): void {
  commitTogether(store, storedValues(next));
}
