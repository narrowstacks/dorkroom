import { afterEach, describe, expect, it } from 'vitest';
import {
  addRoll,
  getUnreadableRecords,
  KEYS,
  storage,
} from './film-log-storage';
import { buildUnreadableExport, unreadableNote } from './film-log-unreadable';

afterEach(() => storage.clearAll());

describe('unreadable film log records', () => {
  it('has nothing to offer when everything was read', () => {
    addRoll({
      cameraId: 'c',
      process: 'bw',
      status: 'active',
      startedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(getUnreadableRecords()).toEqual([]);
    expect(unreadableNote(getUnreadableRecords())).toBeNull();
  });

  it('counts and exports the records of every collection as stored', () => {
    storage.set(KEYS.rolls, JSON.stringify([{ id: 'r', status: 'lost' }]));
    storage.set(KEYS.cameras, 'not json');
    const records = getUnreadableRecords();
    expect(unreadableNote(records)).toMatch(/^2 records .* They are kept/);
    expect(buildUnreadableExport(records, 'now')).toEqual({
      app: 'dorkroom',
      kind: 'film-log-unreadable',
      exportedAt: 'now',
      records: { rolls: [{ id: 'r', status: 'lost' }], cameras: ['not json'] },
    });
    expect(unreadableNote(records.slice(0, 1))).toMatch(/^1 record .* It is/);
  });
});
