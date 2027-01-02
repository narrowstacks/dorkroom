import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('gives the real reason when a restore has yet to finish', async () => {
    vi.resetModules();
    const log = await import('./film-log-storage');
    const { blockedByNewerFilmLog: blocked } =
      await import('./film-log-read-only');
    const { markReadOnly } = await import('./stored-collection');
    log.storage.set('schemaVersion', '1');
    log.storage.set('pendingCommit', JSON.stringify({ rolls: '[]' }));
    markReadOnly(log.storage);
    expect(log.isRestoreUnfinished()).toBe(true);
    const alerts = (await import('@/test/react-native')).shownAlerts;
    expect(blocked()).toBe(true);
    expect(alerts.at(-1)?.message).toContain('Nothing was saved');
    expect(alerts.at(-1)?.message).not.toContain('newer version');
  });
});
