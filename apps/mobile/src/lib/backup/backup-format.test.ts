import { describe, expect, it } from 'vitest';
import { buildRollsExport } from '@/lib/film-log-export';
import { storedSchemaVersion } from '@/lib/schema-version';
import type { JsonObject } from '@/lib/stored-collection';
import {
  camerasSchema,
  customBrandsSchema,
  customMountsSchema,
  lensesSchema,
  rollsSchema,
} from '@/schemas/film-log.schema';
import { memoryStore } from '@/test/backup-device';
import { camera, fullLog, roll, shot, stored } from '@/test/backup-fixtures';
import {
  backupFileName,
  buildBackup,
  type BuildBackupInput,
  isSafePhotoName,
  parseBackup,
  type ParsedBackup,
  photoNames,
  snapshotLog,
} from './backup-format';

const input = (
  store: Record<string, string>,
  over: Partial<BuildBackupInput> = {}
): BuildBackupInput => ({
  log: snapshotLog(memoryStore(store)),
  timerPresets: { records: [], quarantine: [] },
  favoriteToolIds: [],
  photoFiles: new Map([
    ['one.jpg', 10],
    ['two.jpg', 20],
  ]),
  includePhotos: true,
  appVersion: '2026.10.30',
  createdAt: '2027-01-02T12:00:00.000Z',
  ...over,
});

const textOf = (store: Record<string, string>): string =>
  JSON.stringify(buildBackup(input(store)).document);

function parsed(text: string): ParsedBackup {
  const result = parseBackup(text);
  if (!result.ok) throw new Error(result.reason);
  return result.backup;
}

const reason = (text: string): string => {
  const result = parseBackup(text);
  return result.ok ? 'ok' : result.reason;
};

/** A backup's JSON with some of it replaced. */
const edited = (over: JsonObject): string =>
  JSON.stringify({
    ...buildBackup(input(stored(fullLog))).document,
    ...over,
  });

describe('a backup', () => {
  it('carries every collection and field through, unknown ones too', () => {
    const backup = parsed(textOf(stored(fullLog)));
    expect(backup.records).toEqual(fullLog);
    expect(backup.photosIncluded).toBe(true);
    expect(backup.appVersion).toBe('2026.10.30');
  });

  it('carries what the phone could not read', () => {
    const broken = { id: 'r9', note: 'no camera' };
    const backup = parsed(
      textOf({
        rolls: JSON.stringify([...fullLog.rolls, broken]),
        'rolls.quarantine': JSON.stringify(['{"older":1}']),
        cameras: '[{"id":"cam1",',
      })
    );
    expect(backup.records.rolls).toEqual(fullLog.rolls);
    expect(backup.quarantine.rolls).toEqual([
      '{"older":1}',
      JSON.stringify(broken),
    ]);
    expect(backup.quarantine.cameras).toEqual(['[{"id":"cam1",']);
  });

  it('lists the photos it has, and counts those that are gone', () => {
    const built = buildBackup(
      input(stored(fullLog), { photoFiles: new Map([['one.jpg', 10]]) })
    );
    expect(built.photos).toEqual([{ name: 'one.jpg', size: 10 }]);
    expect(built.photoBytes).toBe(10);
    expect(built.missingPhotos).toBe(1);
  });

  it('leaves the photos out when asked, but not their frames', () => {
    const built = buildBackup(input(stored(fullLog), { includePhotos: false }));
    expect(built.photos).toEqual([]);
    expect(built.document.photos).toEqual({ included: false, count: 0 });
    expect(built.document.collections.rolls).toEqual(fullLog.rolls);
  });

  it('is named by the local date', () => {
    expect(backupFileName(new Date(2027, 0, 2, 23, 59))).toBe(
      'dorkroom-film-log-2027-01-02.zip'
    );
  });
});

describe('the text an earlier version exported', () => {
  // Built by the code that shipped it, from records as it read them.
  const text = JSON.stringify(
    buildRollsExport({
      rolls: rollsSchema.parse(fullLog.rolls),
      cameras: camerasSchema.parse(fullLog.cameras),
      lenses: lensesSchema.parse(fullLog.lenses),
      customBrands: customBrandsSchema.parse(fullLog.customBrands),
      customMounts: customMountsSchema.parse(fullLog.customMounts),
      exportedAt: '2026-11-01T08:00:00.000Z',
    }),
    null,
    2
  );

  it('reads back as the records, without the labels added for people', () => {
    const backup = parsed(text);
    expect(backup.source).toBe('text-export');
    expect(backup.createdAt).toBe('2026-11-01T08:00:00.000Z');
    expect(backup.records.rolls).toEqual(
      JSON.parse(JSON.stringify(rollsSchema.parse(fullLog.rolls)))
    );
    expect(backup.records.cameras).toEqual(fullLog.cameras);
    expect(backup.photosIncluded).toBe(false);
  });

  it('reads an export from before custom brands and mounts', () => {
    const old = JSON.parse(text);
    delete old.customBrands;
    delete old.customMounts;
    const backup = parsed(JSON.stringify(old));
    expect(backup.records.rolls).toHaveLength(2);
    expect(backup.records.customBrands).toEqual([]);
  });

  it('reads it out of a mail, with words around it', () => {
    expect(
      parsed(`\uFEFFMy log:\n\n${text}\n\nSent from my phone`).records.rolls
    ).toHaveLength(2);
  });
});

describe('a file that cannot be used', () => {
  it.each([
    ['', 'not-backup'],
    ['hello', 'not-backup'],
    ['null', 'not-backup'],
    ['[]', 'not-backup'],
    ['12', 'not-backup'],
    ['{"kind":"film-log-backup"}', 'not-backup'],
    ['{"app":"dorkroom","kind":"other"}', 'not-backup'],
    ['{"app":"dorkroom","kind":"film-log-backup"}', 'damaged'],
    ['{"app":"dorkroom","kind":"film-log","version":1}', 'damaged'],
    ['{"app":"dorkroom","kind":"film-log","version":2,"rolls":[]}', 'newer'],
  ])('%s is %s', (text, expected) => {
    expect(reason(text)).toBe(expected);
  });

  it('is damaged when cut short', () => {
    const text = textOf(stored(fullLog));
    expect(reason(text.slice(0, text.length / 2))).toBe('damaged');
    expect(reason(text.slice(0, -1))).toBe('damaged');
  });

  it('is refused when a newer app version wrote it', () => {
    expect(reason(edited({ formatVersion: 2 }))).toBe('newer');
    expect(reason(edited({ schemaVersion: 99 }))).toBe('newer');
    expect(reason(edited({ formatVersion: 'x' }))).toBe('damaged');
    expect(reason(edited({ schemaVersion: -1 }))).toBe('damaged');
    expect(reason(edited({ collections: [] }))).toBe('damaged');
  });

  it('is refused, not crashed on, when nested absurdly deep', () => {
    const deep = `${'['.repeat(5000)}${']'.repeat(5000)}`;
    const text = edited({}).replace('"photos":{', `"deep":${deep},"photos":{`);
    expect(reason(text)).toBe('damaged');
  });
});

describe('damaged records', () => {
  it('are counted and kept as text while the rest is read', () => {
    const bad = [
      null,
      7,
      'x',
      {},
      [],
      roll('bad', { cameraId: 3 }),
      roll('bad', { shots: 'none' }),
      roll('', {}),
    ];
    const backup = parsed(
      edited({ collections: { rolls: [...bad, roll('good')], cameras: {} } })
    );
    expect(backup.records.rolls).toEqual([roll('good')]);
    expect(backup.damaged.rolls).toEqual(bad.map((r) => JSON.stringify(r)));
    expect(backup.damaged.cameras).toEqual(['{}']);
  });

  it('leave a roll with one damaged frame readable, and keep the frame in it', () => {
    const damaged = roll('r', { shots: [{ id: 1, photo: { width: 2 } }] });
    const backup = parsed(edited({ collections: { rolls: [damaged] } }));
    expect(backup.records.rolls).toEqual([damaged]);
    expect(photoNames(backup.records.rolls)).toEqual([]);
  });

  it('include a number too large to be one', () => {
    const text = edited({
      collections: { rolls: [roll('r', { iso: 123456 }), roll('ok')] },
    }).replace('123456', '1e999');
    const backup = parsed(text);
    expect(backup.records.rolls).toEqual([roll('ok')]);
    expect(backup.damaged.rolls).toHaveLength(1);
  });

  it('of other sections cost only themselves', () => {
    const backup = parsed(
      edited({
        quarantine: 5,
        timerPresets: [{ id: 'p' }],
        favoriteToolIds: ['meter', 4],
        photos: null,
      })
    );
    expect(backup.records.rolls).toEqual(fullLog.rolls);
    expect(backup.damagedPresets).toBe(1);
    expect(backup.timerPresets.quarantine).toEqual(['{"id":"p"}']);
    expect(backup.favoriteToolIds).toEqual(['meter']);
  });
});

describe('one id used twice', () => {
  it('drops a word-for-word repeat and keeps a different record', () => {
    const backup = parsed(
      edited({
        collections: {
          cameras: [
            camera('c', { name: 'A' }),
            camera('c', { name: 'A' }),
            camera('c', { name: 'B' }),
            camera('c-2', { name: 'C' }),
          ],
          rolls: [roll('r', { shots: [shot('s'), shot('s', { notes: 'x' })] })],
        },
      })
    );
    expect(backup.records.cameras.map((c) => [c.id, c.name])).toEqual([
      ['c', 'A'],
      ['c-3', 'B'],
      ['c-2', 'C'],
    ]);
    expect(backup.repeated).toBe(1);
    expect(backup.renumbered).toBe(1);
    expect(backup.records.rolls[0]?.shots).toEqual([
      shot('s'),
      shot('s-2', { notes: 'x' }),
    ]);
  });
});

it('names collections only a newer app knows', () => {
  expect(
    parsed(edited({ collections: { rolls: [], scans: [{}] } }))
      .unknownCollections
  ).toEqual(['scans']);
});

it.each([
  ['a.jpg', true],
  ['mk3x-9f.jpg', true],
  ['../a.jpg', false],
  ['a/b.jpg', false],
  ['a\\b.jpg', false],
  ['..', false],
  ['.hidden', false],
  ['a..jpg', false],
  ['', false],
  ['file:a', false],
])('photo name %s is safe: %s', (name, safe) => {
  expect(isSafePhotoName(name)).toBe(safe);
});

describe('a log a newer app version saved', () => {
  it.each(['7', 'seven', '99999999999999999999'])(
    'at version %s is refused politely by this one',
    (schemaVersion) => {
      const store = memoryStore({ ...stored(fullLog), schemaVersion });
      const { document } = buildBackup(
        input(stored(fullLog), { schemaVersion: storedSchemaVersion(store) })
      );
      expect(String(document.schemaVersion)).toBe(schemaVersion);
      expect(reason(JSON.stringify(document))).toBe('newer');
    }
  );
});

describe('words with braces around an exported log', () => {
  const text = JSON.stringify(
    {
      app: 'dorkroom',
      kind: 'film-log',
      version: 1,
      rolls: [roll('r', { notes: 'a "quoted } brace" {' })],
    },
    null,
    2
  );

  it.each([
    ['before', `{see below} ${text}`],
    ['after', `${text}\n\nThanks :-} {bye}`],
    ['on both sides, unbalanced', `:-{ "log" {\n${text}\n} }`],
    ['that look like ours', `It starts {"app":"dorkroom"} or so: ${text} }`],
    ['that look like ours, unclosed', `{"app":"dorkroom" is it: ${text} }`],
  ])('%s', (_, content) => {
    expect(parsed(content).records.rolls).toEqual([
      roll('r', { notes: 'a "quoted } brace" {' }),
    ]);
  });

  it('are still no backup without one', () => {
    expect(reason('{see below} :-}')).toBe('not-backup');
    expect(reason(`{x} ${text.slice(0, -40)}`)).toBe('damaged');
  });

  it('do not take for ever', () => {
    const many = '{"app":"dorkroom"'.repeat(100_000);
    const start = performance.now();
    expect(reason(many)).toBe('damaged');
    expect(performance.now() - start).toBeLessThan(5000);
  });
});

describe('the frames of a roll', () => {
  const read = (shots: JsonObject['shots']) =>
    parsed(edited({ collections: { rolls: [roll('r', { shots })] } })).records
      .rolls[0]?.shots;

  it('that are not frames stay where they are', () => {
    const shots = [null, shot('s'), 7, 'x', shot('s', { notes: 'b' }), []];
    expect(read(shots)).toEqual([
      null,
      shot('s'),
      7,
      'x',
      shot('s-2', { notes: 'b' }),
      [],
    ]);
  });

  it('get the ids the log shows them under', () => {
    const shots = [{ id: 's' }, shot('s'), shot('s'), { id: 's-2' }];
    const expected = [{ id: 's' }, shot('s'), shot('s-2'), { id: 's-2' }];
    expect(read(shots)).toEqual(expected);
    expect(rollsSchema.parse([roll('r', { shots })])[0]?.shots).toEqual([
      shot('s'),
      shot('s-2'),
    ]);
  });
});
