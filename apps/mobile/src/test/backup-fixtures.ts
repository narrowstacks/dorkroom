// A film log with every stored field set, for the backup tests.
import type { JsonObject } from '@/lib/stored-collection';

const at = '2026-05-01T10:00:00.000Z';

export const photo = (fileName: string, capturedAt = at): JsonObject => ({
  fileName,
  width: 4032,
  height: 3024,
  capturedAt,
  source: 'meter',
  grayscale: true,
});

export const shot = (id: string, over: JsonObject = {}): JsonObject => ({
  id,
  frameNumber: 1,
  source: 'manual',
  ...over,
});

export const roll = (id: string, over: JsonObject = {}): JsonObject => ({
  id,
  cameraId: 'cam1',
  process: 'bw',
  status: 'finished',
  shots: [],
  startedAt: at,
  createdAt: at,
  updatedAt: at,
  ...over,
});

export const camera = (id: string, over: JsonObject = {}): JsonObject => ({
  id,
  name: 'FM2',
  format: '35mm',
  createdAt: at,
  ...over,
});

export const fullRoll = roll('r1', {
  name: 'Zürich 雪 📷',
  filmStockId: 'hp5',
  filmStockName: 'Ilford HP5 Plus',
  iso: 800,
  pushPull: 1,
  back: 'A12 #1',
  status: 'developed',
  finishedAt: at,
  notes: 'Line one\nLine "two"',
  aFieldFromTheFuture: { nested: [1, 2, 3] },
  development: {
    developedAt: at,
    recipeId: 'rec1',
    recipeName: 'HP5 in DD-X',
    developer: 'DD-X',
    dilution: '1+4',
    temperatureF: 68,
    timeSeconds: 540,
    shootingIso: 800,
    notes: 'gentle',
    futureKey: true,
  },
  shots: [
    shot('s1', {
      aperture: 5.6,
      shutterSpeed: 0.008,
      lensId: 'lens1',
      fixedLensName: '90mm f/3.5',
      back: 'A12 #2',
      notes: 'frame note',
      place: 'Bahnhof',
      takenAt: at,
      source: 'meter',
      photo: photo('one.jpg'),
      location: {
        latitude: 47.37,
        longitude: 8.54,
        accuracyMeters: 12,
        altitudeMeters: 408,
        capturedAt: at,
        heading: 90,
      },
      deletedLensName: 'kept though this build may not know it',
    }),
    shot('s2', { frameNumber: 2, photo: photo('two.jpg') }),
  ],
});

/** One record or more per collection, every field of each set. */
export const fullLog = {
  rolls: [fullRoll, roll('r2', { status: 'active' })],
  cameras: [
    camera('cam1', {
      backs: ['A12 #1', 'A12 #2'],
      notes: 'CLA 2020',
      brand: 'Nikon',
      mountId: 'custom-mount-1',
    }),
    camera('cam2', {
      name: 'GW690',
      format: '120',
      fixedLens: { name: 'EBC', focalLength: 90, maxAperture: 3.5, coat: 1 },
    }),
  ],
  lenses: [
    {
      id: 'lens1',
      name: '50mm',
      cameraId: 'cam1',
      focalLength: 50,
      maxAperture: 1.8,
      notes: 'sharp',
      createdAt: at,
      brand: 'Nikon',
      mountId: 'custom-mount-1',
    },
  ],
  customFilms: [
    { id: 'custom-1', brand: 'Foma', name: '400', iso: 400, process: 'bw' },
  ],
  customBrands: [{ id: 'custom-brand-1', name: 'Zenobia', createdAt: at }],
  customMounts: [{ id: 'custom-mount-1', name: 'Praktina', createdAt: at }],
};

/** A log as the store holds it. */
export const stored = (
  log: Partial<Record<keyof typeof fullLog, JsonObject[]>>
) => ({
  ...Object.fromEntries(
    Object.entries(log).map(([key, records]) => [key, JSON.stringify(records)])
  ),
  schemaVersion: '1',
});

export const timerPreset: JsonObject = {
  id: 'p1',
  name: 'Rodinal 1+50',
  stages: [
    {
      id: 'dev',
      kind: 'dev',
      name: 'Develop',
      durationSeconds: 660,
      temperatureF: 68,
      agitation: null,
      agitationPattern: null,
    },
  ],
  createdAt: at,
  updatedAt: at,
};
