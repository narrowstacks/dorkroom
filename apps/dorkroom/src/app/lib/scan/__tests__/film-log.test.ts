import { describe, expect, it } from 'vitest';
import { hasPlaces, readFilmLog } from '../film-log';
import { frameFileStem, framePhotoTags, splitCamera } from '../photo-tags';

const CARD = { film: 'HP5', camera: '', iso: '', date: '', notes: '' };

/** As loose as a file from anywhere. */
interface ExportedRoll {
  cameraId?: string;
  cameraName?: string;
  filmStockName?: string;
  iso?: number;
  shots: Partial<
    Record<
      'frameNumber' | 'aperture' | 'lensId' | 'lensName',
      string | number
    > & { location: { latitude: number; longitude: number } }
  >[];
}

const exported = (roll: ExportedRoll) =>
  JSON.stringify({
    app: 'dorkroom',
    kind: 'film-log',
    version: 1,
    cameras: [{ id: 'c', name: 'FM2', brand: 'Nikon' }],
    lenses: [{ id: 'l', name: 'Zoom 35-70mm', focalLength: 35 }],
    rolls: [{ id: 'r', ...roll }],
  });

const CSV = [
  'Frame,Taken at (local ISO 8601),Aperture,Shutter (s),Shutter,ISO,Lens,Place,Latitude,Longitude,Accuracy (m),Back,Notes',
  '2,2026-11-13T15:04:05-08:00,8,0.008,1/125,400,"Nikkor 50mm, old",Pier,37.5,-122.25,10,,"\'=sky ""blue"""',
  '1,,,,,400,,,,,,,',
  '',
].join('\r\n');

describe('readFilmLog', () => {
  it('reads the JSON export, without what is malformed', () => {
    const [roll] =
      readFilmLog(
        exported({
          cameraId: 'c',
          cameraName: 'Nikon FM2',
          filmStockName: 'HP5',
          iso: 800,
          shots: [
            { frameNumber: 2, aperture: 'wide', lensId: 'l', lensName: 'Zoom' },
            { aperture: 8 },
            { frameNumber: 1, location: { latitude: 200, longitude: 0 } },
          ],
        })
      ) ?? [];
    expect(roll).toMatchObject({
      film: 'HP5',
      camera: 'Nikon FM2',
      cameraMaker: 'Nikon',
      iso: 800,
    });
    expect(roll.frames.map(({ number }) => number)).toEqual([1, 2]);
    expect(roll.frames[0].location).toBeUndefined();
    expect(roll.frames[1]).toMatchObject({ focalLength: 35, lens: 'Zoom' });
    expect(roll.frames[1].aperture).toBeUndefined();
  });

  it('reads a CSV roll with quotes, guards and local times', () => {
    const [roll] = readFilmLog(CSV) ?? [];
    expect(roll).toMatchObject({ iso: 400, date: '2026-11-13' });
    expect(roll.frames).toHaveLength(2);
    expect(roll.frames[1]).toEqual({
      number: 2,
      takenAt: { local: '2026-11-13T15:04:05', offset: '-08:00' },
      aperture: 8,
      shutterSeconds: 0.008,
      lens: 'Nikkor 50mm, old',
      focalLength: 50,
      notes: '=sky "blue"',
      place: 'Pier',
      location: { latitude: 37.5, longitude: -122.25 },
    });
  });

  it('takes no focal length from the name of a zoom', () => {
    const [roll] =
      readFilmLog(
        exported({ shots: [{ frameNumber: 1, lensName: 'Zoom 35-70mm' }] })
      ) ?? [];
    expect(roll.frames[0].focalLength).toBeUndefined();
  });

  it.each(['', 'hello', '{', '{"app":"other"}', 'a,b\r\n1,2'])(
    'turns down %j',
    (source) => expect(readFilmLog(source)).toBeNull()
  );
});

describe('framePhotoTags', () => {
  const [log] = readFilmLog(CSV) ?? [];
  const tags = (includeLocation: boolean, number = 2) =>
    framePhotoTags({
      roll: { ...CARD, notes: 'Roll note.', date: '2026-11-01' },
      number,
      log,
      includeLocation,
      scannedAt: new Date(2027, 0, 2, 3, 4, 5),
    });

  it('says nothing about places until asked to', () => {
    expect(hasPlaces(log)).toBe(true);
    expect(JSON.stringify(tags(false))).not.toMatch(/Pier|37\.5|122/);
    expect(tags(true)).toMatchObject({
      caption: 'HP5, frame 2. =sky "blue". Roll note. Pier',
      location: { latitude: 37.5, longitude: -122.25 },
    });
  });

  it("falls back to the roll's date for a frame without a time", () => {
    expect(tags(false).takenAt?.local).toBe('2026-11-13T15:04:05');
    expect(tags(false, 30).takenAt).toEqual({ local: '2026-11-01T00:00:00' });
    expect(tags(false).scannedAt.local).toBe('2027-01-02T03:04:05');
  });

  it('splits a camera after a maker it knows', () => {
    expect(splitCamera('Nikon FM2')).toEqual({ maker: 'Nikon', model: 'FM2' });
    expect(splitCamera('Mystery 35')).toEqual({ model: 'Mystery 35' });
    expect(splitCamera('Mystery 35', 'Mystery').model).toBe('35');
  });
});

describe('frameFileStem', () => {
  it.each([
    ['Portra 400', 7, 'Portra-400_frame-07'],
    ['', 12, 'roll_frame-12'],
    ['../a\\b: "c"?', 100, 'a-b-c_frame-100'],
    ['フジ 400', 0, 'フジ-400_frame-00'],
  ])('names %j frame %d', (film, number, stem) =>
    expect(frameFileStem(film, number)).toBe(stem)
  );
});
