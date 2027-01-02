import { describe, expect, it } from 'vitest';
import { isReadOnly, markReadOnly } from '@/lib/stored-collection';
import { memoryStore } from '@/test/backup-device';
import {
  commitTogether,
  finishPendingCommit,
  hasPendingCommit,
  JOURNAL_KEY,
  settledReader,
} from './journal';

const before = { rolls: 'old rolls', cameras: 'old cameras' };
const after = { rolls: 'new rolls', cameras: 'new cameras', lenses: 'new' };
const closed = new Error('closed');

describe('commitTogether', () => {
  it('sets every key and leaves no journal', () => {
    const store = memoryStore(before);
    commitTogether(store, after);
    expect(Object.fromEntries(store.values)).toEqual(after);
  });

  it('changes nothing when any one write fails', () => {
    for (const failing of [JOURNAL_KEY, ...Object.keys(after)]) {
      const store = memoryStore(before);
      let failed = false;
      store.beforeSet = (key) => {
        if (key === failing && !failed) {
          failed = true;
          throw new Error('disk full');
        }
      };
      expect(() => commitTogether(store, after)).toThrow('disk full');
      expect(Object.fromEntries(store.values)).toEqual(before);
    }
  });

  it('is complete or not begun wherever the app is closed', () => {
    // A closed app runs no more code: every later write fails too, and the
    // store keeps exactly what was written.
    const writes = [JOURNAL_KEY, ...Object.keys(after)];
    writes.forEach((_, closeAt) => {
      const store = memoryStore(before);
      let count = 0;
      store.beforeSet = () => {
        if (count >= closeAt) throw closed;
        count += 1;
      };
      store.remove = () => {
        throw closed;
      };
      expect(() => commitTogether(store, after)).toThrow(closed);

      const reopened = memoryStore(Object.fromEntries(store.values));
      finishPendingCommit(reopened);
      expect(Object.fromEntries(reopened.values)).toEqual(
        closeAt === 0 ? before : after
      );
    });
  });

  it('refuses a read-only store', () => {
    const store = memoryStore(before);
    markReadOnly(store);
    expect(() => commitTogether(store, after)).toThrow('read-only');
    expect(Object.fromEntries(store.values)).toEqual(before);
  });
});

describe('finishPendingCommit', () => {
  it('does nothing without a journal', () => {
    const store = memoryStore(before);
    expect(finishPendingCommit(store)).toBe(false);
    expect(Object.fromEntries(store.values)).toEqual(before);
  });

  it('drops a journal it cannot read and keeps the data', () => {
    const store = memoryStore({ ...before, [JOURNAL_KEY]: '{"rolls":' });
    expect(finishPendingCommit(store)).toBe(false);
    expect(Object.fromEntries(store.values)).toEqual(before);
  });

  it('refuses writes until it has room to finish', () => {
    const store = memoryStore({
      ...before,
      [JOURNAL_KEY]: JSON.stringify(after),
    });
    store.beforeSet = () => {
      throw new Error('disk full');
    };
    finishPendingCommit(store);
    expect(isReadOnly(store)).toBe(true);
    expect(store.getString(JOURNAL_KEY)).toBeDefined();
  });
});

describe('a journal that cannot be taken away', () => {
  const later = {
    rolls: 'logged since',
    cameras: 'new cameras',
    lenses: 'new',
  };

  it('is never applied again over later data', () => {
    const store = memoryStore(before);
    store.remove = () => false;
    commitTogether(store, after);
    for (const [key, value] of Object.entries(later)) store.set(key, value);
    const reopened = memoryStore(Object.fromEntries(store.values));
    expect(finishPendingCommit(reopened)).toBe(false);
    expect(Object.fromEntries(reopened.values)).toEqual(later);
  });

  it('is not applied again after it was finished at a start', () => {
    const store = memoryStore({
      ...before,
      [JOURNAL_KEY]: JSON.stringify(after),
    });
    store.remove = () => false;
    expect(finishPendingCommit(store)).toBe(true);
    expect(isReadOnly(store)).toBe(false);
    store.set('rolls', 'logged since');
    expect(finishPendingCommit(store)).toBe(false);
    expect(store.getString('rolls')).toBe('logged since');
  });

  it('stops all writes when it cannot be marked as done either', () => {
    const store = memoryStore(before);
    let writes = 0;
    store.beforeSet = () => {
      writes += 1;
      if (writes > 4) throw new Error('disk full');
    };
    store.remove = () => false;
    expect(() => commitTogether(store, after)).toThrow();
    expect(hasPendingCommit(store)).toBe(true);
    expect(isReadOnly(store)).toBe(true);
    const { getString } = settledReader(store);
    expect(Object.keys(after).map(getString)).toEqual(Object.values(after));
  });

  it('is pending when a new key cannot be removed while going back', () => {
    const store = memoryStore(before);
    store.beforeSet = (key) => {
      if (key === 'cameras') throw new Error('disk full');
    };
    store.remove = () => false;
    // `lenses` is new and is written first, so going back has to remove it.
    const { lenses, ...rest } = after;
    expect(() => commitTogether(store, { lenses, ...rest })).toThrow(
      'disk full'
    );
    expect(hasPendingCommit(store)).toBe(true);
  });
});
