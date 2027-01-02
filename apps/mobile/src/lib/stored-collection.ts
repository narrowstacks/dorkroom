// Read and write a JSON array of records kept under one MMKV key, without ever
// losing a record, or a part of one, that fails its schema (issue #532).
//
// Reads are per element: valid records load, invalid ones are skipped. Nothing
// is moved on read, so the hooks can parse during render. A write never
// destroys data it could not read:
//
// - A record nobody changed is written back exactly as it was stored, with the
//   keys the schema does not list and the values it reads as absent.
// - A changed record keeps its unknown keys. Values in it that could not be
//   read (a malformed `location`, a damaged frame) are first copied to the
//   quarantine, then left out.
// - A record that does not parse at all is moved to the quarantine.
//
// The quarantine, `<key>.quarantine`, is an append-only, de-duplicated JSON
// array of raw JSON strings. A whole record is kept as stored. A part of one
// is kept inside its parents' ids, such as `{"id":"r1","shots":[<frame>]}`, so
// it is still known where it belongs.
import { z } from 'zod';
import { freshIds } from '@/lib/fresh-ids';

/** Any value `JSON.parse` can produce: the shape of a stored record before it
 * is validated. */
export type JsonValue =
  string | number | boolean | null | JsonValue[] | JsonObject;

const quarantineSchema = z.array(z.string());

export type JsonObject = { [key: string]: JsonValue };

/** The subset of an MMKV instance this module uses. */
export interface StringStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
}

export const quarantineKey = (key: string): string => `${key}.quarantine`;

export const isJsonObject = (
  value: JsonValue | undefined
): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const idSchema = z.object({ id: z.string() });

function idOf(value: JsonValue): string | undefined {
  return idSchema.safeParse(value).data?.id;
}

/** What `value` is once stored: no undefined fields, nothing but JSON. */
function toJson<T>(value: T): JsonValue {
  return JSON.parse(JSON.stringify(value));
}

function sameJson(a: JsonValue | undefined, b: JsonValue | undefined): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => sameJson(item, b[i]));
  }
  if (!isJsonObject(a) || !isJsonObject(b)) return false;
  const keys = Object.keys(a);
  const others = new Set(Object.keys(b));
  return (
    keys.length === others.size &&
    keys.every((key) => others.has(key) && sameJson(a[key], b[key]))
  );
}

// --- What a schema knows ----------------------------------------------------

/** The schema inside the wrappers that make a field optional or tolerant. */
function unwrap(schema: z.core.$ZodType): z.core.$ZodType {
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodCatch
  ) {
    return unwrap(schema.def.innerType);
  }
  if (schema instanceof z.ZodPipe) return unwrap(schema.def.in);
  return schema;
}

/** The fields an object schema lists, by name. */
function fieldsOf(
  schema: z.core.$ZodType
): Map<string, z.core.$ZodType> | undefined {
  const inner = unwrap(schema);
  // In brackets: the name is Zod's, and the lint rule on names is about ours.
  return inner instanceof z.ZodObject
    ? new Map(Object.entries(inner['shape']))
    : undefined;
}

/** The element schema of a list of objects, such as a roll's frames. */
function elementOf(schema: z.core.$ZodType): z.core.$ZodType | undefined {
  const inner = unwrap(schema);
  if (!(inner instanceof z.ZodArray)) return undefined;
  const element = unwrap(inner.def.element);
  return element instanceof z.ZodObject ? element : undefined;
}

/** A stored list's elements next to what each was read as. An element that
 * could not be read was skipped, so it has no `was`. */
function pairElements(
  element: z.core.$ZodType,
  raw: JsonValue[],
  was: JsonValue[]
): { raw: JsonValue; was: JsonValue | undefined }[] {
  const allRead = raw.length === was.length;
  let next = 0;
  return raw.map((item) => ({
    raw: item,
    was:
      allRead || z.safeParse(element, item).success ? was[next++] : undefined,
  }));
}

/** Every part of a stored value that `was`, the value read from it, is missing
 * because it could not be read, each inside its parents' ids. Keys the schema
 * does not list are not among them: those are kept in place. */
function unreadParts(
  schema: z.core.$ZodType,
  raw: JsonValue,
  was: JsonValue
): JsonValue[] {
  const element = elementOf(schema);
  if (element && Array.isArray(raw) && Array.isArray(was)) {
    return pairElements(element, raw, was).flatMap((pair) =>
      (pair.was === undefined
        ? [pair.raw]
        : unreadParts(element, pair.raw, pair.was)
      ).map((part) => [part])
    );
  }
  const fields = fieldsOf(schema);
  if (!fields || !isJsonObject(raw) || !isJsonObject(was)) return [];
  const id = idOf(raw);
  return [...fields].flatMap(([key, field]) => {
    const stored = raw[key];
    if (stored === undefined || stored === null) return [];
    const read = was[key];
    const parts =
      read === undefined || read === null
        ? [stored]
        : unreadParts(field, stored, read);
    return parts.map((part) =>
      id === undefined ? { [key]: part } : { id, [key]: part }
    );
  });
}

/** What to store for a changed value: `now`, plus the keys of the stored value
 * that the schema does not list. `was` is what the stored value was read as.
 * A sub-object without an id (a location, a photo) that changed was replaced,
 * so it takes nothing from the old one. */
function reconcile(
  schema: z.core.$ZodType,
  raw: JsonValue,
  was: JsonValue,
  now: JsonValue
): JsonValue {
  const element = elementOf(schema);
  if (element) {
    if (!Array.isArray(raw) || !Array.isArray(was) || !Array.isArray(now)) {
      return now;
    }
    const pairs = pairElements(element, raw, was);
    return now.map((item) => {
      const id = idOf(item);
      const pair = pairs.find(
        (p) => p.was !== undefined && id !== undefined && idOf(p.was) === id
      );
      if (pair?.was === undefined) return item;
      return sameJson(pair.was, item) && idOf(pair.raw) === id
        ? pair.raw
        : reconcile(element, pair.raw, pair.was, item);
    });
  }
  const fields = fieldsOf(schema);
  if (!fields || !isJsonObject(raw) || !isJsonObject(was) || !isJsonObject(now))
    return now;
  const kept = Object.entries(raw).flatMap(([key, stored]) => {
    const field = fields.get(key);
    const value = now[key];
    if (!field) return [[key, value ?? stored] as const];
    if (value === undefined) return [];
    const read = was[key];
    const merges =
      read !== undefined &&
      (elementOf(field) !== undefined || sameJson(read, value));
    return [
      [key, merges ? reconcile(field, stored, read, value) : value] as const,
    ];
  });
  const storedKeys = new Set(Object.keys(raw));
  const added = Object.entries(now).filter(([key]) => !storedKeys.has(key));
  return Object.fromEntries([...kept, ...added]);
}

// --- Reading ----------------------------------------------------------------

interface StoredRecord<T> {
  raw: JsonValue;
  /** The id it is read with: its own, or a fresh one when it repeats the id of
   * an earlier record. */
  id: string | undefined;
  value: T;
}

interface Decoded<T> {
  records: StoredRecord<T>[];
  /** Raw JSON of everything that did not decode. */
  invalid: string[];
}

function decodeRaw<T>(
  raw: string | undefined,
  schema: z.ZodType<T>
): Decoded<T> {
  // A missing key is a fresh install, not a failed read.
  if (!raw) return { records: [], invalid: [] };
  let json: JsonValue;
  try {
    json = JSON.parse(raw);
  } catch {
    return { records: [], invalid: [raw] };
  }
  if (!Array.isArray(json)) return { records: [], invalid: [raw] };
  const records: StoredRecord<T>[] = [];
  const invalid: string[] = [];
  for (const item of json) {
    const result = schema.safeParse(item);
    if (result.success) {
      records.push({ raw: item, id: idOf(item), value: result.data });
    } else invalid.push(JSON.stringify(item));
  }
  // Two records with one id could only be edited and deleted together.
  for (const [index, id] of freshIds(records.map((r) => r.id))) {
    const record = records[index];
    if (!record || !isJsonObject(record.raw)) continue;
    const renamed = schema.safeParse({ ...record.raw, id });
    if (renamed.success) {
      records[index] = { raw: record.raw, id, value: renamed.data };
    }
  }
  return { records, invalid };
}

// The last value decoded with each schema. One edit reads the same string
// several times (the action, the write, every mounted hook) and validating it
// is nearly all of the cost on a long film log. It also hands every reader the
// same objects, so a write can tell an untouched record by identity. Records
// are therefore never changed in place, only replaced.
const lastDecoded = new WeakMap<
  z.ZodType,
  { raw: string | undefined; decoded: Decoded<unknown> }
>();

function decode<T>(raw: string | undefined, schema: z.ZodType<T>): Decoded<T> {
  const last = lastDecoded.get(schema);
  if (last && last.raw === raw) {
    // SAFETY: an entry is only ever stored below, under the schema that
    // produced its values, so they have that schema's output type.
    return last.decoded as Decoded<T>;
  }
  const decoded = decodeRaw(raw, schema);
  lastDecoded.set(schema, { raw, decoded });
  return decoded;
}

/** Pure: the records in a stored value that pass `schema`. */
export function parseCollection<T>(
  raw: string | undefined,
  schema: z.ZodType<T>
): T[] {
  return decode(raw, schema).records.map((record) => record.value);
}

// --- Quarantine -------------------------------------------------------------

/** The stored quarantine entries. A value that is not a string array is kept
 * whole as one entry, so a damaged quarantine is never overwritten either. */
function readQuarantine(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const result = quarantineSchema.safeParse(JSON.parse(raw));
    if (result.success) return result.data;
  } catch {
    // Fall through: keep the unreadable value as an entry.
  }
  return [raw];
}

/** What a stored collection holds, with nothing left out: the records that pass
 * `schema`, as stored (keys it does not list included), and the raw JSON of
 * everything else, quarantined before or not yet. */
export interface RawCollection {
  records: JsonObject[];
  quarantine: string[];
}

export const isJsonText = (value: JsonValue | undefined): value is string =>
  typeof value === 'string';

export function readRawCollection(
  store: Pick<StringStore, 'getString'>,
  key: string,
  schema: z.ZodType
): RawCollection {
  const raw = store.getString(key);
  const unreadable = new Set(getQuarantined(store, key));
  if (!raw) return { records: [], quarantine: [...unreadable] };
  let json: JsonValue;
  try {
    json = JSON.parse(raw);
  } catch {
    json = null;
  }
  if (!Array.isArray(json)) {
    return { records: [], quarantine: [...unreadable.add(raw)] };
  }
  const records: JsonObject[] = [];
  for (const item of json) {
    if (isJsonObject(item) && schema.safeParse(item).success) {
      records.push(item);
    } else {
      unreadable.add(JSON.stringify(item));
    }
  }
  return { records, quarantine: [...unreadable] };
}

/** The raw entries quarantined for `key`, oldest first. */
export function getQuarantined(
  store: Pick<StringStore, 'getString'>,
  key: string
): string[] {
  return readQuarantine(store.getString(quarantineKey(key)));
}

function quarantine(store: StringStore, key: string, invalid: string[]): void {
  if (invalid.length === 0) return;
  const existing = getQuarantined(store, key);
  const merged = [...new Set([...existing, ...invalid])];
  if (merged.length > existing.length) {
    store.set(quarantineKey(key), JSON.stringify(merged));
  }
}

const unreadEntries = <T>(
  schema: z.ZodType<T>,
  record: StoredRecord<T>
): string[] =>
  unreadParts(schema, record.raw, toJson(record.value)).map((part) =>
    JSON.stringify(part)
  );

/** Everything under `key` that could not be read: what is in the quarantine,
 * and what the next write would put there. Writes nothing. */
export function unreadableEntries<T>(
  store: StringStore,
  key: string,
  schema: z.ZodType<T>
): string[] {
  const { records, invalid } = decode(store.getString(key), schema);
  return [
    ...new Set([
      ...getQuarantined(store, key),
      ...invalid,
      ...records.flatMap((record) => unreadEntries(schema, record)),
    ]),
  ];
}

// --- Writing ----------------------------------------------------------------

// Stores whose on-device data was written by a newer app version (see
// lib/schema-version.ts). Nothing may be written to them: this build cannot
// know what a newer format needs, and a write would replace it.
const readOnlyStores = new WeakSet<StringStore>();

/** Refuse every later `writeCollection` and `migrateCollection` on `store`. */
export function markReadOnly(store: StringStore): void {
  readOnlyStores.add(store);
}

export const isReadOnly = (store: StringStore): boolean =>
  readOnlyStores.has(store);

/** A record nobody changed, as it was stored. Only a fresh id is written, so
 * that it stays when the record it repeated is gone. */
function untouched<T>({ raw, id }: StoredRecord<T>): JsonValue {
  return isJsonObject(raw) && id !== undefined && raw.id !== id
    ? { ...raw, id }
    : raw;
}

/** Replace the records under `key` with `items`, keeping what this build could
 * not read (see the top of this file). A no-op on a read-only store. */
export function writeCollection<T>(
  store: StringStore,
  key: string,
  schema: z.ZodType<T>,
  items: T[]
): void {
  if (readOnlyStores.has(store)) return;
  const { records, invalid } = decode(store.getString(key), schema);
  const byValue = new Map(records.map((record) => [record.value, record]));
  const byId = new Map(records.map((record) => [record.id, record]));
  const unchanged = new Set<StoredRecord<T>>();
  const next = items.map((item) => {
    const same = byValue.get(item);
    if (same) {
      unchanged.add(same);
      return untouched(same);
    }
    const now = toJson(item);
    const id = idOf(now);
    const record = id === undefined ? undefined : byId.get(id);
    if (!record) return now;
    const was = toJson(record.value);
    if (sameJson(was, now)) {
      unchanged.add(record);
      return untouched(record);
    }
    return reconcile(schema, record.raw, was, now);
  });
  // The quarantine first, so a crash in between leaves a copy too many rather
  // than one too few.
  quarantine(store, key, [
    ...invalid,
    ...records
      .filter((record) => !unchanged.has(record))
      .flatMap((record) => unreadEntries(schema, record)),
  ]);
  store.set(key, JSON.stringify(next));
}

/** Run `migrate` over every stored record and write back those that then pass
 * `schema`, as migrated rather than as parsed: parsing strips keys the schema
 * does not list and blanks malformed tolerant fields, and opening a store must
 * not do that to data nobody edited. A record that still fails is quarantined
 * as it was stored, before migration, so nothing is lost. A value that is not
 * a JSON array is left for the next `writeCollection` to quarantine. */
export function migrateCollection<T>(
  store: StringStore,
  key: string,
  schema: z.ZodType<T>,
  migrate: (item: JsonValue) => JsonValue
): void {
  if (readOnlyStores.has(store)) return;
  const raw = store.getString(key);
  if (!raw) return;
  let json: JsonValue;
  try {
    json = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(json)) return;
  const valid: JsonValue[] = [];
  const invalid: string[] = [];
  for (const item of json) {
    let migrated: JsonValue;
    try {
      migrated = migrate(item);
    } catch {
      invalid.push(JSON.stringify(item));
      continue;
    }
    if (schema.safeParse(migrated).success) valid.push(migrated);
    else invalid.push(JSON.stringify(item));
  }
  quarantine(store, key, invalid);
  const next = JSON.stringify(valid);
  if (next !== raw) store.set(key, next);
}
