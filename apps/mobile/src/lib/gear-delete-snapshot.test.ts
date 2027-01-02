// Deleting a camera or a lens must not cost a roll its history (#540): the
// name is kept on the rolls and frames that used it, and everything that names
// gear reads it from there.
import { beforeEach, describe, expect, it } from 'vitest';
import { frameLensName, lensChoices } from '@/lib/camera-lenses';
import { filmLogStats } from '@/lib/film-log-collection';
import { rollToCsv } from '@/lib/film-log-csv';
import { buildRollsExport } from '@/lib/film-log-export';
import {
  addCamera,
  addLens,
  addRoll,
  addShot,
  deleteCamera,
  deleteLens,
  getCameras,
  getLenses,
  getRolls,
  KEYS,
  setCameras,
  setLenses,
  setRolls,
  storage,
  updateRoll,
  updateShot,
} from '@/lib/film-log-storage';
import { rollCameraName, rollCameraOptions } from '@/lib/gear-display';
import { matchFilmLog } from '@/lib/home/film-log-matches';
import { rollSpotlightItem } from '@/lib/spotlight-index';

const noLiveLens = () => undefined;

function seed() {
  const camera = addCamera({
    name: 'Bessa R',
    brand: 'Voigtländer',
    format: '35mm',
  });
  const lens = addLens({ name: 'Ultron 35mm' });
  const roll = addRoll({
    cameraId: camera.id,
    process: 'bw',
    status: 'active',
    startedAt: '2026-06-20T00:00:00.000Z',
  });
  const shot = addShot(roll.id, {
    frameNumber: 1,
    source: 'manual',
    lensId: lens.id,
  });
  if (!shot) throw new Error('the shot was not stored');
  return { camera, lens, roll, shot };
}

beforeEach(() => {
  setRolls([]);
  setCameras([]);
  setLenses([]);
});

describe('deleting gear a roll used', () => {
  it("keeps the camera's and the lens's name everywhere they show", () => {
    const { camera, lens } = seed();
    deleteCamera(camera.id);
    deleteLens(lens.id);
    expect(getCameras()).toEqual([]);
    expect(getLenses()).toEqual([]);

    const rolls = getRolls();
    const [roll] = rolls;
    expect(rollCameraName(roll, [])).toBe('Voigtländer Bessa R');
    expect(frameLensName(roll.shots[0], noLiveLens)).toBe('Ultron 35mm');

    const exported = buildRollsExport({
      rolls,
      cameras: [],
      lenses: [],
      exportedAt: '2026-06-21T00:00:00.000Z',
    });
    expect(exported.rolls[0].cameraName).toBe('Voigtländer Bessa R');
    expect(exported.rolls[0].shots[0].lensName).toBe('Ultron 35mm');
    expect(
      rollToCsv(roll, {
        cameraName: 'Voigtländer Bessa R',
        lensName: noLiveLens,
      })
    ).toContain('Ultron 35mm');
    expect(
      filmLogStats(rolls, [], new Date('2026-07-01')).topCamera?.name
    ).toBe('Voigtländer Bessa R');
    expect(
      matchFilmLog('bessa ultron', { rolls, cameras: [], lenses: [] }).rolls
    ).toHaveLength(1);
    expect(JSON.stringify(rollSpotlightItem(roll, [], []))).toContain(
      'Bessa R'
    );
  });

  it('leaves other rolls and the roll dates untouched', () => {
    const { camera } = seed();
    const other = addRoll({
      cameraId: 'another',
      process: 'color',
      status: 'finished',
      startedAt: '2026-06-01T00:00:00.000Z',
    });
    const before = getRolls();
    deleteCamera(camera.id);
    const after = getRolls();
    expect(after.find((r) => r.id === other.id)).toEqual(
      before.find((r) => r.id === other.id)
    );
    expect(after.map((r) => r.updatedAt)).toEqual(
      before.map((r) => r.updatedAt)
    );
  });

  it('keeps the names through an edit of the roll and the frame', () => {
    const { camera, lens, roll, shot } = seed();
    deleteCamera(camera.id);
    deleteLens(lens.id);
    updateRoll(roll.id, { cameraId: camera.id, notes: 'foggy' });
    updateShot(roll.id, shot.id, { lensId: lens.id, notes: 'sharp' });
    const [stored] = getRolls();
    expect(rollCameraName(stored, [])).toBe('Voigtländer Bessa R');
    expect(frameLensName(stored.shots[0], noLiveLens)).toBe('Ultron 35mm');
    expect(rollCameraOptions([], stored)).toEqual([
      { label: 'Voigtländer Bessa R', value: camera.id },
    ]);
    expect(
      lensChoices({ kind: 'interchangeable', lenses: [] }, [], stored.shots[0])
    ).toEqual([{ id: lens.id, name: 'Ultron 35mm' }]);
  });

  it('stops showing the old lens when the frame gets another or none', () => {
    const { lens, roll, shot } = seed();
    deleteLens(lens.id);
    updateShot(roll.id, shot.id, { lensId: undefined });
    expect(frameLensName(getRolls()[0].shots[0], noLiveLens)).toBeUndefined();
    const next = addLens({ name: 'Skopar 21mm' });
    updateShot(roll.id, shot.id, { lensId: next.id });
    expect(frameLensName(getRolls()[0].shots[0], () => next.name)).toBe(
      'Skopar 21mm'
    );
  });
});

describe('a film log stored before the names were kept', () => {
  const old = [
    {
      id: 'r1',
      cameraId: 'gone',
      process: 'bw',
      status: 'finished',
      shots: [{ id: 's1', frameNumber: 1, lensId: 'gone', source: 'manual' }],
      startedAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('reads and writes back unchanged', () => {
    storage.set(KEYS.rolls, JSON.stringify(old));
    const read = getRolls();
    expect(JSON.parse(JSON.stringify(read))).toEqual(old);
    setRolls(read);
    expect(JSON.parse(storage.getString(KEYS.rolls) ?? '')).toEqual(old);
    expect(rollCameraName(read[0], [])).toBeUndefined();
  });

  it('reads a malformed name as none and keeps the roll', () => {
    storage.set(
      KEYS.rolls,
      JSON.stringify([
        {
          ...old[0],
          deletedCameraName: 5,
          shots: [{ ...old[0].shots[0], deletedLensName: {} }],
        },
      ])
    );
    expect(getRolls()).toHaveLength(1);
    expect(rollCameraName(getRolls()[0], [])).toBeUndefined();
  });
});
