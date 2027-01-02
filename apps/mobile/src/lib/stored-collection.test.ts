import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type FilmRoll, filmRollSchema } from '@/schemas/film-log.schema';
import {
  addShot,
  deleteCamera,
  deleteRoll,
  getCameras,
  getRolls,
  KEYS,
  removeShot,
  setRolls,
  storage,
  updateCamera,
  updateRoll,
  updateShot,
} from './film-log-storage';
import { getQuarantined, unreadableEntries } from './stored-collection';

const at = '2026-06-20T00:00:00.000Z';
const roll = <T>(id: string, extra?: T) => ({
  id,
  cameraId: 'cam1',
  process: 'bw',
  status: 'finished',
  shots: [{ id: `${id}-f1`, frameNumber: 1, source: 'manual' }],
  startedAt: at,
  createdAt: at,
  updatedAt: at,
  ...extra,
});
const frame = <T>(id: string, extra?: T) => ({
  id,
  frameNumber: 1,
  source: 'manual',
  ...extra,
});

const store = (rolls: ReturnType<typeof roll>[]) =>
  storage.set(KEYS.rolls, JSON.stringify(rolls));
const stored = (key: string = KEYS.rolls) =>
  JSON.parse(storage.getString(key) ?? '[]');
const quarantined = () =>
  getQuarantined(storage, KEYS.rolls).map((entry) => JSON.parse(entry));
const unreadable = () =>
  unreadableEntries(storage, KEYS.rolls, filmRollSchema).map((entry) =>
    JSON.parse(entry)
  );

beforeEach(() => storage.clearAll());
afterEach(() => storage.clearAll());

// One of everything this build reads as absent or does not know.
const badLocation = { latitude: 'north', longitude: 2 };
const damaged = roll('odd', {
  rating: 5,
  development: { developedAt: at, timeSeconds: 'nine', batch: 'B7' },
  shots: [
    frame('f1', { location: badLocation, mood: 'dim' }),
    frame('f2', {
      location: { latitude: 1, longitude: 2, accuracyMeters: 'close' },
      photo: {
        fileName: 'a.jpg',
        width: 1,
        height: 1,
        capturedAt: at,
        source: 'library',
        rotation: 90,
      },
    }),
    { id: 'bad', frameNumber: 'three', notes: 'keep me' },
  ],
});

describe('a record nobody changed', () => {
  it('is written back exactly as stored when another one is edited', () => {
    store([roll('a'), damaged, roll('b', { development: 'soon' })]);
    updateRoll('a', { name: 'Renamed' });
    expect(stored()[0].name).toBe('Renamed');
    expect(JSON.stringify(stored()[1])).toBe(JSON.stringify(damaged));
    expect(stored()[2].development).toBe('soon');
    expect(quarantined()).toEqual([]);
  });

  it('is also recognised when the caller hands over a copy', () => {
    store([roll('a'), damaged]);
    const copy: FilmRoll[] = structuredClone(getRolls());
    setRolls([...copy].reverse());
    expect(stored()).toEqual([damaged, roll('a')]);
  });

  it('keeps unknown keys and damaged values on cameras too', () => {
    const camera = {
      id: 'c2',
      name: 'FM2',
      format: '35mm',
      createdAt: at,
      mountId: 42,
      shutterCount: 12000,
    };
    storage.set(
      KEYS.cameras,
      JSON.stringify([{ ...camera, id: 'c1', mountId: 'm' }, camera])
    );
    updateCamera('c1', { name: 'F3' });
    expect(stored(KEYS.cameras)).toEqual([
      { ...camera, id: 'c1', mountId: 'm', name: 'F3' },
      camera,
    ]);
    updateCamera('c2', { name: 'FE' });
    const { mountId: _damaged, ...rest } = camera;
    expect(stored(KEYS.cameras)[1]).toEqual({ ...rest, name: 'FE' });
    expect(getQuarantined(storage, KEYS.cameras)).toEqual([
      JSON.stringify({ id: 'c2', mountId: 42 }),
    ]);
  });
});

describe('a changed record', () => {
  it('keeps its unknown keys and quarantines what could not be read', () => {
    store([damaged]);
    updateRoll('odd', { name: 'Renamed' });
    const [saved] = stored();
    expect(saved).toMatchObject({
      name: 'Renamed',
      rating: 5,
      development: { developedAt: at, batch: 'B7' },
    });
    expect(saved.development).not.toHaveProperty('timeSeconds');
    // Its frames were not changed, so they stay as stored; the damaged one
    // moves out.
    expect(saved.shots).toEqual(damaged.shots.slice(0, 2));
    expect(quarantined()).toEqual([
      { id: 'odd', shots: [{ id: 'f1', location: badLocation }] },
      {
        id: 'odd',
        shots: [{ id: 'f2', location: { accuracyMeters: 'close' } }],
      },
      { id: 'odd', shots: [damaged.shots[2]] },
      { id: 'odd', development: { timeSeconds: 'nine' } },
    ]);
    // Later writes add no second copy.
    updateRoll('odd', { name: 'Again' });
    updateShot('odd', 'f1', { notes: 'x' });
    expect(quarantined()).toHaveLength(4);
  });

  it('keeps the unknown keys of an edited frame and its photo', () => {
    store([damaged]);
    updateShot('odd', 'f1', { notes: 'x' });
    updateShot('odd', 'f2', { notes: 'y' });
    const [first, second] = stored()[0].shots;
    expect(first).toEqual({
      id: 'f1',
      frameNumber: 1,
      source: 'manual',
      mood: 'dim',
      notes: 'x',
    });
    expect(second.photo.rotation).toBe(90);
    expect(second.location).toEqual({ latitude: 1, longitude: 2 });
  });

  it('takes nothing from a sub-object that was replaced or removed', () => {
    store([damaged]);
    updateRoll('odd', { development: { developedAt: 'later' } });
    updateShot('odd', 'f2', { photo: undefined, location: undefined });
    expect(stored()[0].development).toEqual({ developedAt: 'later' });
    expect(stored()[0].shots[1]).toEqual(frame('f2'));
  });

  it('copies the unreadable parts of a deleted roll first', () => {
    store([damaged]);
    deleteRoll('odd');
    expect(stored()).toEqual([]);
    expect(quarantined()).toHaveLength(4);
  });
});

describe('a damaged frame', () => {
  it('does not hide its roll or the good frames', () => {
    store([damaged]);
    expect(getRolls()[0]?.shots.map((shot) => shot.id)).toEqual(['f1', 'f2']);
  });

  it('survives adding a frame to its roll', () => {
    store([damaged]);
    addShot('odd', { frameNumber: 4, source: 'meter' });
    expect(getRolls()[0]?.shots).toHaveLength(3);
    expect(quarantined()).toContainEqual({
      id: 'odd',
      shots: [damaged.shots[2]],
    });
  });

  it('is listed as unreadable before and after a write moves it', () => {
    storage.set(KEYS.rolls, JSON.stringify([damaged, { id: 'hopeless' }]));
    const before = unreadable();
    expect(before).toHaveLength(5);
    expect(before).toContainEqual({ id: 'hopeless' });
    expect(quarantined()).toEqual([]);
    updateRoll('odd', { name: 'Renamed' });
    expect(unreadable()).toHaveLength(5);
  });
});

describe('repeated ids', () => {
  it('deletes one roll and keeps the others, with ids that stay', () => {
    store([
      roll('a', { name: 'One' }),
      roll('a', { name: 'Two' }),
      roll('a-2', { name: 'Three' }),
      roll('a', { name: 'Four' }),
    ]);
    const ids = getRolls().map((r) => r.id);
    expect(ids).toEqual(['a', 'a-3', 'a-2', 'a-4']);
    deleteRoll('a');
    expect(getRolls().map((r) => [r.id, r.name])).toEqual([
      ['a-3', 'Two'],
      ['a-2', 'Three'],
      ['a-4', 'Four'],
    ]);
    updateRoll('a-4', { name: 'Edited' });
    expect(getRolls().map((r) => r.name)).toEqual(['Two', 'Three', 'Edited']);
  });

  it('deletes and edits one frame of several with the same id', () => {
    store([
      roll('a', {
        shots: [
          frame('f', { notes: 'one' }),
          frame('f', { notes: 'two', mood: 'dim' }),
          frame('f', { notes: 'three' }),
        ],
      }),
    ]);
    removeShot('a', 'f');
    expect(getRolls()[0]?.shots.map((s) => [s.id, s.notes])).toEqual([
      ['f-2', 'two'],
      ['f-3', 'three'],
    ]);
    updateShot('a', 'f-2', { notes: 'edited' });
    expect(stored()[0].shots).toEqual([
      frame('f-2', { notes: 'edited', mood: 'dim' }),
      frame('f-3', { notes: 'three' }),
    ]);
  });

  it('keeps references to a repeated camera id on the first one', () => {
    const camera = { id: 'c', name: 'One', format: '35mm', createdAt: at };
    storage.set(
      KEYS.cameras,
      JSON.stringify([camera, { ...camera, name: 'Two' }])
    );
    expect(getCameras().map((c) => [c.id, c.name])).toEqual([
      ['c', 'One'],
      ['c-2', 'Two'],
    ]);
    deleteCamera('c-2');
    expect(getCameras().map((c) => c.name)).toEqual(['One']);
  });
});
