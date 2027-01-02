// Replaces several keys of a store as one step (#533).
//
// MMKV writes one key at a time, and a restore changes every collection. So the
// new values are first written together under one key, the journal; that single
// write is the moment the change happens. Then each key is set and the journal
// removed. If the app is closed in between, `finishPendingCommit` completes the
// job when the store is next opened, before anything reads it. If the journal
// itself cannot be written, nothing has changed.
//
// A journal that still stands will be applied at the next start, so nothing may
// be written to the store before that: the store is read-only until then.
// `hasPendingCommit` tells a caller whose commit threw which of the two it is;
// while it is true, everything the change needs must be kept.
import { z } from 'zod';
import { isFromNewerBuild } from '@/lib/schema-version';
import {
  isReadOnly,
  markReadOnly,
  type StringStore,
} from '@/lib/stored-collection';

export const JOURNAL_KEY = 'pendingCommit';

export interface JournaledStore extends StringStore {
  remove(key: string): boolean;
}

/** Left under the key when the journal is used up but cannot be removed. Not
 * JSON, so it can never be applied. */
const DONE = 'done';

const journalSchema = z.record(z.string(), z.string());

function readJournal(
  raw: string | undefined
): Record<string, string> | undefined {
  if (!raw) return undefined;
  try {
    const result = journalSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

function writeAll(store: StringStore, values: Record<string, string>): void {
  for (const [key, value] of Object.entries(values)) {
    // A key that holds the value already tells no listener anything new.
    if (store.getString(key) !== value) store.set(key, value);
  }
}

/** Takes the journal away, or makes sure it can never be applied again: MMKV
 * reports a failed removal by returning false. False when neither worked. */
function clearJournal(store: JournaledStore): boolean {
  try {
    if (!store.remove(JOURNAL_KEY)) store.set(JOURNAL_KEY, DONE);
    return true;
  } catch {
    return false;
  }
}

function putBack(
  store: JournaledStore,
  before: readonly (readonly [key: string, value: string | undefined])[]
): boolean {
  try {
    for (const [key, value] of before) {
      if (store.getString(key) === value) continue;
      if (value !== undefined) store.set(key, value);
      else if (!store.remove(key)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function pendingValues(store: StringStore): Record<string, string> | undefined {
  // A newer version's log is never touched, so its journal is not ours to run.
  return isFromNewerBuild(store)
    ? undefined
    : readJournal(store.getString(JOURNAL_KEY));
}

/** Whether a commit waits for the next start to finish. The store is read-only
 * until then. */
export const hasPendingCommit = (store: StringStore): boolean =>
  pendingValues(store) !== undefined;

/** Reads the store as it will be once a waiting commit has finished, not the
 * mix of old and new it may hold until then. */
export function settledReader(
  store: StringStore
): Pick<StringStore, 'getString'> {
  const pending = new Map(Object.entries(pendingValues(store) ?? {}));
  return { getString: (key) => pending.get(key) ?? store.getString(key) };
}

/** Sets every value or none. Throws when it could not (a full disk), with the
 * store as it was, or when the store is read-only. If `hasPendingCommit` is
 * true after it threw, every value is set at the next start instead. */
export function commitTogether(
  store: JournaledStore,
  values: Record<string, string>
): void {
  if (isReadOnly(store)) throw new Error('The store is read-only');
  const before = Object.keys(values).map(
    (key) => [key, store.getString(key)] as const
  );
  store.set(JOURNAL_KEY, JSON.stringify(values));
  try {
    writeAll(store, values);
    if (!clearJournal(store)) throw new Error('The journal is still there');
  } catch (error) {
    // Otherwise the journal stays, and the whole change is completed when the
    // store is next opened. Until then nothing may be written for it to undo.
    if (!putBack(store, before) || !clearJournal(store)) markReadOnly(store);
    throw error;
  }
}

/** Completes a commit that was cut short. Returns whether there was one. */
export function finishPendingCommit(store: JournaledStore): boolean {
  const raw = store.getString(JOURNAL_KEY);
  if (raw === undefined) return false;
  const values = readJournal(raw);
  if (!values) {
    // Used up or unreadable: it can never be applied, so it does no harm.
    store.remove(JOURNAL_KEY);
    return false;
  }
  try {
    writeAll(store, values);
    if (clearJournal(store)) return true;
  } catch {
    // No room to finish.
  }
  // Keep the journal for the next start and refuse writes until then, or the
  // finished commit would undo them.
  markReadOnly(store);
  return true;
}
