// The film log and timer stores opened as the app opens them. Read-only cannot be
// undone, so every test loads its own copy of the modules, with its own store.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JOURNAL_KEY } from './backup/journal';
import { SCHEMA_VERSION_KEY } from './schema-version';

beforeEach(() => {
  vi.resetModules();
});

const loadFilmLog = () => import('./film-log-storage');

const createdAt = '2026-01-01T00:00:00.000Z';
const roll = {
  id: 'r1',
  cameraId: 'cam1',
  process: 'bw',
  status: 'active',
  shots: [
    {
      id: 's1',
      frameNumber: 1,
      source: 'manual',
      photo: {
        fileName: 'kept.jpg',
        width: 1,
        height: 1,
        capturedAt: createdAt,
        source: 'library',
      },
    },
  ],
  startedAt: createdAt,
  createdAt,
  updatedAt: createdAt,
};

/** One valid record per collection, as a build before versions stored them. */
const unversioned = {
  rolls: [roll],
  cameras: [{ id: 'cam1', name: 'FM2', format: '35mm', createdAt }],
  lenses: [{ id: 'lens1', name: '50mm', createdAt }],
  customFilms: [
    { id: 'custom-1', brand: 'Foma', name: '400', iso: 400, process: 'bw' },
  ],
  customBrands: [{ id: 'custom-brand-1', name: 'Zenobia', createdAt }],
  customMounts: [{ id: 'custom-mount-1', name: 'Praktina', createdAt }],
};

type FilmLog = Awaited<ReturnType<typeof loadFilmLog>>;

const seed = (log: FilmLog) => {
  log.storage.clearAll();
  for (const key of Object.values(log.KEYS)) {
    log.storage.set(key, JSON.stringify(unversioned[key]));
  }
};

const contents = (log: FilmLog) =>
  Object.fromEntries(
    log.storage.getAllKeys().map((key) => [key, log.storage.getString(key)])
  );

describe('opening the film log', () => {
  it('stamps a fresh install at module load', async () => {
    const log = await loadFilmLog();
    expect(log.storeOpenResult).toEqual({ state: 'fresh', version: 1 });
    expect(log.storage.getString(SCHEMA_VERSION_KEY)).toBe('1');
    expect(log.isFilmLogReadOnly()).toBe(false);
  });

  it('loads every collection stored without a version, unchanged', async () => {
    const log = await loadFilmLog();
    seed(log);
    const before = contents(log);
    expect(log.openFilmLog().state).toBe('migrated');
    expect(contents(log)).toEqual({ ...before, [SCHEMA_VERSION_KEY]: '1' });
    expect(log.getRolls()).toEqual(unversioned.rolls);
    expect(log.getCameras()).toEqual(unversioned.cameras);
    expect(log.getLenses()).toEqual(unversioned.lenses);
    expect(log.getCustomFilms()).toEqual(unversioned.customFilms);
    expect(log.getCustomBrands()).toEqual(unversioned.customBrands);
    expect(log.getCustomMounts()).toEqual(unversioned.customMounts);
  });

  it('finishes a restore the app was closed in', async () => {
    const log = await loadFilmLog();
    seed(log);
    log.openFilmLog();
    const restored = [{ ...roll, id: 'restored' }];
    log.storage.set(
      JOURNAL_KEY,
      JSON.stringify({ rolls: JSON.stringify(restored), cameras: '[]' })
    );
    log.openFilmLog();
    expect(log.getRolls()).toEqual(restored);
    expect(log.getCameras()).toEqual([]);
    expect(log.getLenses()).toEqual(unversioned.lenses);
    expect(log.storage.getString(JOURNAL_KEY)).toBeUndefined();
  });

  it('leaves a newer version to finish its own restore', async () => {
    const log = await loadFilmLog();
    seed(log);
    log.storage.set(SCHEMA_VERSION_KEY, '99');
    log.storage.set(JOURNAL_KEY, JSON.stringify({ rolls: '[]' }));
    const before = contents(log);
    log.openFilmLog();
    expect(contents(log)).toEqual(before);
  });

  it.each(['rolls', 'customBrands', 'customMounts'] as const)(
    'sees %s alone as existing data, not a fresh install',
    async (key) => {
      const log = await loadFilmLog();
      log.storage.clearAll();
      log.storage.set(key, JSON.stringify(unversioned[key]));
      expect(log.openFilmLog().state).toBe('migrated');
    }
  );

  it('reads a newer version, and no action changes its data or photos', async () => {
    const log = await loadFilmLog();
    const { ensurePhotoDir, photoUri } = await import('./film-log-photos');
    const files = await import('expo-file-system/legacy');
    await ensurePhotoDir();
    await files.writeAsStringAsync(photoUri('kept.jpg'), 'jpeg-bytes');
    seed(log);
    log.storage.set(SCHEMA_VERSION_KEY, '99');
    const before = contents(log);

    expect(log.openFilmLog()).toEqual({ state: 'future', version: '99' });
    expect(log.isFilmLogReadOnly()).toBe(true);
    expect(log.getRolls()).toEqual(unversioned.rolls);

    // The results callers act on must say that nothing was stored.
    expect(
      log.addShot('r1', { frameNumber: 2, source: 'meter' })
    ).toBeUndefined();
    expect(log.markRollShot('r1')).toBe(false);
    expect(log.markRollDevelopedByHand('r1')).toBe(false);
    expect(log.markRollDeveloped('r1', { developedAt: createdAt })).toBe(false);

    log.setShotPhoto('r1', 's1', {
      fileName: 'other.jpg',
      width: 1,
      height: 1,
      capturedAt: createdAt,
      source: 'library',
    });
    log.updateShot('r1', 's1', { notes: 'changed' });
    log.removeShot('r1', 's1');
    log.updateRoll('r1', { name: 'changed' });
    log.deleteRoll('r1');
    log.addRoll({
      cameraId: 'cam1',
      process: 'bw',
      status: 'active',
      startedAt: createdAt,
    });
    log.addCamera({ name: 'New', format: '120' });
    log.updateCamera('cam1', { name: 'changed' });
    log.deleteCamera('cam1');
    log.addLens({ name: 'New' });
    log.updateLens('lens1', { name: 'changed' });
    log.deleteLens('lens1');
    log.addCustomFilm({ brand: 'B', name: 'N', iso: 100, process: 'bw' });
    log.deleteCustomFilm('custom-1');
    log.addCustomBrand('Brand nobody has');
    log.addCustomMount({ id: 'custom-mount-2', name: 'Mount nobody has' });

    expect(contents(log)).toEqual(before);
    const info = await files.getInfoAsync(photoUri('kept.jpg'));
    expect(info.exists).toBe(true);
  });

  it('keeps a corrupt collection whole when the next roll is added', async () => {
    const log = await loadFilmLog();
    const { getQuarantined } = await import('./stored-collection');
    const corrupt = JSON.stringify(unversioned.rolls).slice(0, -5);
    log.storage.clearAll();
    log.storage.set(log.KEYS.rolls, corrupt);
    log.openFilmLog();
    expect(log.storage.getString(log.KEYS.rolls)).toBe(corrupt);
    expect(log.getRolls()).toEqual([]);
    log.addRoll({
      cameraId: 'cam1',
      process: 'bw',
      status: 'active',
      startedAt: createdAt,
    });
    expect(log.getRolls()).toHaveLength(1);
    expect(getQuarantined(log.storage, log.KEYS.rolls)).toEqual([corrupt]);
  });
});

describe('opening the timer store', () => {
  it('leaves the presets and the last run of a newer version alone', async () => {
    const timer = await import('./timer/presets-storage');
    const { LAST_RUN_KEY, saveLastRun } = await import('./timer/last-run');
    const { DEFAULT_BW_STAGES } = await import('./timer/presets');
    timer.storage.set(timer.KEYS.presets, '[{"id":"newer"}]');
    timer.storage.set(LAST_RUN_KEY, '{"newer":true}');
    timer.storage.set(SCHEMA_VERSION_KEY, '99');
    expect(timer.openTimerStore().state).toBe('future');
    timer.addPreset('Rodinal', DEFAULT_BW_STAGES);
    saveLastRun(DEFAULT_BW_STAGES, '', null);
    expect(timer.storage.getString(timer.KEYS.presets)).toBe(
      '[{"id":"newer"}]'
    );
    expect(timer.storage.getString(LAST_RUN_KEY)).toBe('{"newer":true}');
  });
});
