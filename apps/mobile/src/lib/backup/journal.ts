// Replaces several keys of a store as one step (#533).
//
// MMKV writes one key at a time, and a restore changes every collection. So the
// new values are first written together under one key, the journal; that single
// write is the moment the change happens. Then each key is set and the journal
// removed. If the app is closed in between, `finishPendingCommit` completes the
// job when the store is next opened, before anything reads it. If the journal
// itself cannot be written, nothing has changed.
import { z } from 'zod';
import {
  isReadOnly,
  markReadOnly,
  type StringStore,
} from '@/lib/stored-collection';

export const JOURNAL_KEY = 'pendingCommit';

export interface JournaledStore extends StringStore {
  remove(key: string): boolean;
}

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

/** Sets every value or none. Throws when it could not (a full disk), with the
 * store as it was, or when the store is read-only. */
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
  } catch (error) {
    try {
      for (const [key, value] of before) {
        if (value === undefined) store.remove(key);
        else if (store.getString(key) !== value) store.set(key, value);
      }
      store.remove(JOURNAL_KEY);
    } catch {
      // The journal stays, and the whole change is completed when the store is
      // next opened. Until then nothing may be written for it to undo.
      markReadOnly(store);
    }
    throw error;
  }
  store.remove(JOURNAL_KEY);
}

/** Completes a commit that was cut short. Returns whether there was one. */
export function finishPendingCommit(store: JournaledStore): boolean {
  const raw = store.getString(JOURNAL_KEY);
  if (raw === undefined) return false;
  const values = readJournal(raw);
  if (values) {
    try {
      writeAll(store, values);
    } catch {
      // No room to finish. Keep the journal for the next start and refuse
      // writes until then, or the finished commit would undo them.
      markReadOnly(store);
      return true;
    }
  }
  store.remove(JOURNAL_KEY);
  return values !== undefined;
}
