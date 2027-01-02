import { beforeEach, describe, expect, it } from 'vitest';
import { shownAlerts } from '@/test/react-native';
import { blockedByNewerFilmLog } from './film-log-read-only';
import { openFilmLog, storage } from './film-log-storage';

beforeEach(() => {
  shownAlerts.length = 0;
});

describe('blockedByNewerFilmLog', () => {
  it('lets a change through on a log this version can write', () => {
    expect(blockedByNewerFilmLog()).toBe(false);
    expect(shownAlerts).toEqual([]);
  });

  // Last: a store stays read-only for the rest of the run.
  it('stops a change and says what to do on a newer log', () => {
    storage.set('schemaVersion', '99');
    openFilmLog();
    expect(blockedByNewerFilmLog()).toBe(true);
    expect(shownAlerts).toHaveLength(1);
    expect(shownAlerts[0]?.title).toContain('Update Dorkroom');
    expect(shownAlerts[0]?.message).toContain('newer version of Dorkroom');
    expect(shownAlerts[0]?.message).toContain('Update the app');
  });
});
