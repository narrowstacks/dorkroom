import { describe, expect, it } from 'vitest';
import { isReadOnly, markReadOnly } from '@/lib/stored-collection';
import { memoryStore } from '@/test/backup-device';
import { commitTogether, finishPendingCommit, JOURNAL_KEY } from './journal';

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
