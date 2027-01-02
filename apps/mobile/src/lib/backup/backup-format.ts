// The film log backup file's JSON (#533): building it and reading it back.
// Pure, no native code, so it runs outside the app.
//
//   snapshotLog(store) -> LogSnapshot
//     Everything in the film log store, as stored: unlisted keys and records
//     that no longer parse included.
//   buildBackup({ log, timerPresets, favoriteToolIds, photoFiles,
//                 includePhotos, appVersion, createdAt })
//     -> { document, photos, missingPhotos, photoBytes }
//     `JSON.stringify(document)` is the archive's `film-log.json`; `photos` are
//     the files that go beside it under `photos/`.
//   parseBackup(text) -> { ok: true, backup } | { ok: false, reason }
//     Reads a backup's JSON, or the text the app's earlier "Export all data"
//     shared. Never throws.
//
// What comes next, `planImport` and `commitLog`, is in `import-plan.ts`.
//
// Records travel as raw JSON, never as parsed: Zod drops keys a schema does not
// list, and a backup must carry what a newer build added. A record that fails
// its schema is never dropped in silence. It is counted for the summary and its
// text goes to the phone's quarantine, like any record the log cannot read.
import { z } from 'zod';
import {
  COLLECTION_KEYS,
  type PerCollection,
  perCollection,
  SCHEMAS,
} from '@/lib/film-log-collections';
import { freshIds } from '@/lib/fresh-ids';
import {
  CURRENT_SCHEMA_VERSION,
  MIGRATIONS,
  type MigrationStep,
} from '@/lib/schema-version';
import {
  isJsonObject,
  isJsonText,
  type JsonObject,
  type JsonValue,
  type RawCollection,
  readRawCollection,
  type StringStore,
} from '@/lib/stored-collection';
import { timerPresetSchema } from '@/lib/timer/presets';
import { shotSchema } from '@/schemas/film-log.schema';

export const BACKUP_KIND = 'film-log-backup';
/** What the app's earlier "Export all data" text calls itself. */
export const TEXT_EXPORT_KIND = 'film-log';
/** Raise only for a change an older reader would misread. A new optional
 * section or collection is not one: older readers report it and go on. */
export const BACKUP_FORMAT_VERSION = 1;
export const DOCUMENT_ENTRY = 'film-log.json';
export const PHOTO_FOLDER = 'photos/';
/** JSON nested deeper than this is not a film log, and could exhaust the
 * stack of everything that walks it. */
const MAX_DEPTH = 40;

/** The film log store's content, per collection. */
export type LogSnapshot = PerCollection<RawCollection>;

export interface BackupDocument {
  app: 'dorkroom';
  kind: typeof BACKUP_KIND;
  formatVersion: number;
  /** Of the records (`schema-version.ts`), so an older file can be migrated and
   * an older app refuses a newer one. Text only as `storedSchemaVersion` says. */
  schemaVersion: number | string;
  appVersion: string;
  createdAt: string;
  collections: PerCollection<JsonObject[]>;
  /** Raw JSON of records the app could not read, so none is left behind. */
  quarantine: PerCollection<string[]>;
  timerPresets: JsonObject[];
  timerPresetsQuarantine: string[];
  favoriteToolIds: string[];
  photos: { included: boolean; count: number };
}

export function snapshotLog(
  store: Pick<StringStore, 'getString'>
): LogSnapshot {
  return perCollection((key) => readRawCollection(store, key, SCHEMAS[key]));
}

// --- Photos referenced by rolls ---------------------------------------------

/** A photo file name that is one plain file in the photo folder: no path, no
 * leading dot, nothing a file system could read otherwise. */
export const isSafePhotoName = (name: string): boolean =>
  /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(name) && !name.includes('..');

/** A raw roll's frames. */
export function shotsOf(roll: JsonObject): JsonObject[] {
  return Array.isArray(roll.shots) ? roll.shots.filter(isJsonObject) : [];
}

/** A frame's photo. One without a file name (a damaged frame keeps its roll,
 * see `shotsSchema`) is none, so nothing is written into it. */
export function photoOf(shot: JsonObject): JsonObject | undefined {
  return shot.photo !== undefined &&
    isJsonObject(shot.photo) &&
    isJsonText(shot.photo.fileName)
    ? shot.photo
    : undefined;
}

/** The file name of each photo the rolls' frames hold, repeats included. */
export function photoNames(rolls: readonly JsonObject[]): string[] {
  return rolls.flatMap((roll) =>
    shotsOf(roll).flatMap((shot) => {
      const name = photoOf(shot)?.fileName;
      return isJsonText(name) ? [name] : [];
    })
  );
}

// --- Building ----------------------------------------------------------------

export interface PhotoFile {
  name: string;
  size: number;
}

export interface BuildBackupInput {
  log: LogSnapshot;
  /** `storedSchemaVersion` of the store the log was read from; this build's own
   * when left out. */
  schemaVersion?: number | string;
  timerPresets: RawCollection;
  favoriteToolIds: readonly string[];
  /** The photo folder: file name to size in bytes. */
  photoFiles: ReadonlyMap<string, number>;
  includePhotos: boolean;
  appVersion: string;
  /** ISO instant. */
  createdAt: string;
}

export interface BuiltBackup {
  document: BackupDocument;
  /** The files to add under `photos/`; empty without photos. */
  photos: PhotoFile[];
  photoBytes: number;
  /** Frames whose photo file is no longer on the phone. */
  missingPhotos: number;
}

export interface FoundPhotos {
  photos: PhotoFile[];
  bytes: number;
  missing: number;
}

/** The photo files the log's frames use, each once, and how many are gone. */
export function collectPhotos(
  rolls: readonly JsonObject[],
  photoFiles: ReadonlyMap<string, number>
): FoundPhotos {
  const photos: PhotoFile[] = [];
  let bytes = 0;
  let missing = 0;
  for (const name of new Set(photoNames(rolls))) {
    const size = photoFiles.get(name);
    if (size === undefined || !isSafePhotoName(name)) {
      missing += 1;
    } else {
      photos.push({ name, size });
      bytes += size;
    }
  }
  return { photos, bytes, missing };
}

export function buildBackup(input: BuildBackupInput): BuiltBackup {
  const { log, includePhotos } = input;
  const found = collectPhotos(log.rolls.records, input.photoFiles);
  const photos = includePhotos ? found.photos : [];
  return {
    document: {
      app: 'dorkroom',
      kind: BACKUP_KIND,
      formatVersion: BACKUP_FORMAT_VERSION,
      schemaVersion: input.schemaVersion ?? CURRENT_SCHEMA_VERSION,
      appVersion: input.appVersion,
      createdAt: input.createdAt,
      collections: perCollection((key) => log[key].records),
      quarantine: perCollection((key) => log[key].quarantine),
      timerPresets: input.timerPresets.records,
      timerPresetsQuarantine: input.timerPresets.quarantine,
      favoriteToolIds: [...input.favoriteToolIds],
      photos: { included: includePhotos, count: photos.length },
    },
    photos,
    photoBytes: includePhotos ? found.bytes : 0,
    missingPhotos: found.missing,
  };
}

/** "dorkroom-film-log-2027-01-02.zip", by the phone's own calendar. */
export function backupFileName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `dorkroom-film-log-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.zip`;
}

// --- Reading -----------------------------------------------------------------

export type ParseFailure =
  /** Not JSON, or JSON that is not ours. */
  | 'not-backup'
  /** Ours, but cut short or with its structure broken. */
  | 'damaged'
  /** Written in a format or with records only a newer app version reads. */
  | 'newer';

export interface ParsedBackup {
  source: 'backup' | 'text-export';
  /** When it was made, if the file says so. */
  createdAt?: string;
  appVersion?: string;
  /** Valid records, migrated to the current schema version, ids unique. */
  records: PerCollection<JsonObject[]>;
  /** Raw JSON of this file's records that could not be read. */
  damaged: PerCollection<string[]>;
  /** What the phone it came from could not read either, carried along. */
  quarantine: PerCollection<string[]>;
  /** Records that were in the file twice, word for word; read once. */
  repeated: number;
  /** Different records under one id; both kept, the later one under a new id. */
  renumbered: number;
  timerPresets: RawCollection;
  /** Timer presets that could not be read (also in `timerPresets.quarantine`). */
  damagedPresets: number;
  favoriteToolIds: string[];
  /** Whether the file says it carries the photos. */
  photosIncluded: boolean;
  /** Collections only a newer app version knows, left out. */
  unknownCollections: string[];
}

export type ParseResult =
  { ok: true; backup: ParsedBackup } | { ok: false; reason: ParseFailure };

const versionSchema = z.number().int().nonnegative();

/** Where the object that starts at `from` ends, or -1 when it does not. */
function endOfObject(content: string, from: number): number {
  let depth = 0;
  let inText = false;
  for (let at = from; at < content.length; at += 1) {
    const char = content[at];
    if (inText) {
      if (char === '\\') at += 1;
      else if (char === '"') inText = false;
    } else if (char === '"') inText = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return at + 1;
    }
  }
  return -1;
}

/** How both of our files begin. It cannot match inside a JSON string, where
 * the quotes are escaped. */
const OUR_START = /\{\s*"app"\s*:\s*"dorkroom"/g;
/** Each start is read to the end of the text at worst, so not without limit. */
const MAX_STARTS = 50;

/** JSON from a file's text. Text pasted into a mail or a note can have words
 * around the JSON, braces among them, so a failed parse is tried again from
 * where our JSON begins to the brace that closes it. */
function readJson(text: string): JsonValue | undefined {
  const attempt = (candidate: string): JsonValue | undefined => {
    try {
      return JSON.parse(candidate);
    } catch {
      return undefined;
    }
  };
  const whole = attempt(text.replace(/^\uFEFF/, ''));
  if (whole !== undefined) return whole;
  let starts = 0;
  for (const { index } of text.matchAll(OUR_START)) {
    starts += 1;
    if (starts > MAX_STARTS) break;
    const end = endOfObject(text, index);
    const found = end < 0 ? undefined : attempt(text.slice(index, end));
    if (isJsonObject(found) && isOurKind(own(found, 'kind'))) return found;
  }
  // Written by something that put the fields in another order.
  const from = text.indexOf('{');
  const to = text.lastIndexOf('}');
  return from >= 0 && to > from ? attempt(text.slice(from, to + 1)) : undefined;
}

const isOurKind = (kind: JsonValue | undefined): boolean =>
  kind === BACKUP_KIND || kind === TEXT_EXPORT_KIND;

/** Walks without recursion, so the depth it refuses cannot hurt it. */
function isTooDeep(value: JsonValue): boolean {
  let level: JsonValue[] = [value];
  for (let depth = 0; level.length > 0; depth += 1) {
    if (depth > MAX_DEPTH) return true;
    const below: JsonValue[] = [];
    for (const item of level) {
      const children = Array.isArray(item)
        ? item
        : isJsonObject(item)
          ? Object.values(item)
          : [];
      for (const child of children) {
        if (Array.isArray(child) || isJsonObject(child)) below.push(child);
      }
    }
    level = below;
  }
  return false;
}

const own = (object: JsonObject, key: string): JsonValue | undefined =>
  Object.hasOwn(object, key) ? object[key] : undefined;

const text = (value: JsonValue | undefined): string | undefined =>
  isJsonText(value) ? value : undefined;

const strings = (value: JsonValue | undefined): string[] =>
  Array.isArray(value) ? value.filter(isJsonText) : [];

const without = (object: JsonObject, keys: readonly string[]): JsonObject => {
  const dropped = new Set(keys);
  return Object.fromEntries(
    Object.entries(object).filter(([key]) => !dropped.has(key))
  );
};

/** The text export wrote names and labels beside the ids, for people to read.
 * They are not part of a record, so they are dropped. */
function withoutLabels(roll: JsonValue): JsonValue {
  if (!isJsonObject(roll)) return roll;
  const plain = without(roll, ['cameraName']);
  return Array.isArray(plain.shots)
    ? {
        ...plain,
        shots: plain.shots.map((shot) =>
          isJsonObject(shot)
            ? without(shot, ['lensName', 'apertureLabel', 'shutterLabel'])
            : shot
        ),
      }
    : plain;
}

/** The id each record is known by, in order, or undefined for one that repeats
 * an earlier record word for word. A different record under a used id gets a new
 * one derived from it, always the same for the same list: a log and the backup
 * made of it agree, so importing twice still changes nothing. */
export function uniqueIds(
  records: readonly JsonObject[]
): (JsonValue | undefined)[] {
  const ids = new Set(records.map((record) => record.id));
  const seen = new Map<JsonValue | undefined, Set<string>>();
  return records.map((record) => {
    const json = JSON.stringify(record);
    const earlier = seen.get(record.id);
    if (!earlier) {
      seen.set(record.id, new Set([json]));
      return record.id;
    }
    if (earlier.has(json)) return undefined;
    earlier.add(json);
    let n = 2;
    while (ids.has(`${String(record.id)}-${n}`)) n += 1;
    const id = `${String(record.id)}-${n}`;
    ids.add(id);
    return id;
  });
}

interface UniqueRecords {
  records: JsonObject[];
  repeated: number;
  renumbered: number;
}

/** Gives every record its own id and drops word-for-word repeats. */
function withUniqueIds(records: readonly JsonObject[]): UniqueRecords {
  let renumbered = 0;
  const ids = uniqueIds(records);
  const unique = records.flatMap((record, index) => {
    const id = ids[index];
    if (id === undefined) return [];
    if (id === record.id) return [record];
    renumbered += 1;
    return [{ ...record, id }];
  });
  return {
    records: unique,
    repeated: records.length - unique.length,
    renumbered,
  };
}

interface ReadRecords {
  valid: JsonObject[];
  damaged: string[];
}

/** One collection as the file holds it: each record migrated and checked. */
function readRecords(
  value: JsonValue | undefined,
  key: string,
  schema: z.ZodType,
  steps: readonly MigrationStep[]
): ReadRecords {
  if (value === undefined || value === null) return { valid: [], damaged: [] };
  if (!Array.isArray(value)) {
    return { valid: [], damaged: [JSON.stringify(value)] };
  }
  const valid: JsonObject[] = [];
  const damaged: string[] = [];
  for (const item of value) {
    let record: JsonValue = null;
    try {
      record = steps.reduce((acc, step) => step(acc, key), item);
    } catch {
      // Left as null, which fails below.
    }
    // An empty id passes the schema, but nothing could ever refer to it.
    if (
      isJsonObject(record) &&
      record.id !== '' &&
      schema.safeParse(record).success
    ) {
      valid.push(record);
    } else {
      damaged.push(JSON.stringify(item));
    }
  }
  return { valid, damaged };
}

/** The id of an entry of a roll's `shots`, or undefined when the app cannot
 * read it as a frame. */
export const readableShotId = (shot: JsonValue): string | undefined =>
  shotSchema.safeParse(shot).data?.id;

/** A roll whose readable frames all have their own id, the one the log shows
 * them under (`shotsSchema`). What is not readable stays in its place. */
export function withUniqueShots(roll: JsonObject): JsonObject {
  const { shots } = roll;
  if (!Array.isArray(shots)) return roll;
  const fresh = new Map(freshIds(shots.map(readableShotId)));
  if (fresh.size === 0) return roll;
  return {
    ...roll,
    shots: shots.map((shot, index) => {
      const id = fresh.get(index);
      return id !== undefined && isJsonObject(shot) ? { ...shot, id } : shot;
    }),
  };
}

const NEWER: ParseResult = { ok: false, reason: 'newer' };
const DAMAGED: ParseResult = { ok: false, reason: 'damaged' };
const NOT_BACKUP: ParseResult = { ok: false, reason: 'not-backup' };

/** Whether unreadable text is at least the start of one of our files. */
const looksLikeOurs = (content: string): boolean =>
  /"app"\s*:\s*"dorkroom"/.test(content.slice(0, 2000));

export function parseBackup(content: string): ParseResult {
  const json = readJson(content);
  if (json === undefined) return looksLikeOurs(content) ? DAMAGED : NOT_BACKUP;
  if (!isJsonObject(json) || own(json, 'app') !== 'dorkroom') {
    return NOT_BACKUP;
  }
  if (isTooDeep(json)) return DAMAGED;
  switch (own(json, 'kind')) {
    case BACKUP_KIND:
      return parseDocument(json);
    case TEXT_EXPORT_KIND:
      return parseTextExport(json);
    default:
      return NOT_BACKUP;
  }
}

function parseDocument(json: JsonObject): ParseResult {
  const format = versionSchema.safeParse(own(json, 'formatVersion'));
  const stored = own(json, 'schemaVersion');
  // Not a number: a newer build's, see `storedSchemaVersion`.
  if (format.success && isJsonText(stored)) return NEWER;
  const schema = versionSchema.safeParse(stored);
  if (!format.success || !schema.success) return DAMAGED;
  if (
    format.data > BACKUP_FORMAT_VERSION ||
    schema.data > CURRENT_SCHEMA_VERSION
  ) {
    return NEWER;
  }
  const collections = own(json, 'collections');
  if (collections === undefined || !isJsonObject(collections)) return DAMAGED;
  const quarantineValue = own(json, 'quarantine') ?? null;
  const quarantine = isJsonObject(quarantineValue) ? quarantineValue : {};
  const photosValue = own(json, 'photos') ?? null;
  const steps = MIGRATIONS.slice(schema.data);
  const presets = readRecords(
    own(json, 'timerPresets'),
    'presets',
    timerPresetSchema,
    steps
  );
  return {
    ok: true,
    backup: {
      source: 'backup',
      createdAt: text(own(json, 'createdAt')),
      appVersion: text(own(json, 'appVersion')),
      ...readCollections(collections, steps),
      quarantine: perCollection((key) => strings(own(quarantine, key))),
      timerPresets: {
        records: withUniqueIds(presets.valid).records,
        quarantine: [
          ...presets.damaged,
          ...strings(own(json, 'timerPresetsQuarantine')),
        ],
      },
      damagedPresets: presets.damaged.length,
      favoriteToolIds: strings(own(json, 'favoriteToolIds')),
      photosIncluded:
        isJsonObject(photosValue) && own(photosValue, 'included') === true,
      unknownCollections: Object.keys(collections).filter(
        (key) => !COLLECTION_KEYS.some((known) => known === key)
      ),
    },
  };
}

function parseTextExport(json: JsonObject): ParseResult {
  const version = versionSchema.safeParse(own(json, 'version'));
  if (!version.success) return DAMAGED;
  // The text export never went past version 1.
  if (version.data > 1) return NEWER;
  const rolls = own(json, 'rolls');
  if (rolls === undefined) return DAMAGED;
  return {
    ok: true,
    backup: {
      source: 'text-export',
      createdAt: text(own(json, 'exportedAt')),
      ...readCollections(
        {
          ...json,
          rolls: Array.isArray(rolls) ? rolls.map(withoutLabels) : rolls,
        },
        // It predates schema versions, so its records are at version 0.
        MIGRATIONS
      ),
      quarantine: perCollection(() => []),
      timerPresets: { records: [], quarantine: [] },
      damagedPresets: 0,
      favoriteToolIds: [],
      photosIncluded: false,
      unknownCollections: [],
    },
  };
}

function readCollections(
  collections: JsonObject,
  steps: readonly MigrationStep[]
): Pick<ParsedBackup, 'records' | 'damaged' | 'repeated' | 'renumbered'> {
  let repeated = 0;
  let renumbered = 0;
  const read = perCollection((key) => {
    const { valid, damaged } = readRecords(
      own(collections, key),
      key,
      SCHEMAS[key],
      steps
    );
    const unique = withUniqueIds(valid);
    repeated += unique.repeated;
    renumbered += unique.renumbered;
    return {
      damaged,
      records:
        key === 'rolls' ? unique.records.map(withUniqueShots) : unique.records,
    };
  });
  return {
    records: perCollection((key) => read[key].records),
    damaged: perCollection((key) => read[key].damaged),
    repeated,
    renumbered,
  };
}
