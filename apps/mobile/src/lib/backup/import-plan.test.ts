import { describe, expect, it } from 'vitest';
import { COLLECTION_KEYS } from '@/lib/film-log-collections';
import type { JsonObject } from '@/lib/stored-collection';
import { memoryStore } from '@/test/backup-device';
import {
  camera,
  fullLog,
  photo,
  roll,
  shot,
  stored,
  timerPreset,
} from '@/test/backup-fixtures';
import {
  isSafePhotoName,
  parseBackup,
  type ParsedBackup,
  photoNames,
  snapshotLog,
} from './backup-format';
import { commitLog, type PhoneState, planImport } from './import-plan';

function backupOf(
  log: Partial<Record<keyof typeof fullLog, JsonObject[]>>,
  over: JsonObject = {}
): ParsedBackup {
  const result = parseBackup(
    JSON.stringify({
      app: 'dorkroom',
      kind: 'film-log-backup',
      formatVersion: 1,
      schemaVersion: 1,
      appVersion: '2026.10.30',
      collections: log,
      ...over,
    })
  );
  if (!result.ok) throw new Error(result.reason);
  return result.backup;
}

const phoneWith = (
  log: Partial<Record<keyof typeof fullLog, JsonObject[]>> = {},
  over: Partial<PhoneState> = {}
): PhoneState => ({
  log: snapshotLog(memoryStore(stored(log))),
  timerPresets: { records: [], quarantine: [] },
  favoriteToolIds: [],
  photoFiles: new Map(),
  ...over,
});

const sizes = (...names: string[]): Map<string, number> =>
  new Map(names.map((name) => [name, 100]));

const later = '2026-06-01T10:00:00.000Z';
const nameOf = (rolls: readonly JsonObject[], index = 0) =>
  photoNames(rolls)[index];

describe('merging into an empty phone', () => {
  const plan = planImport({
    backup: backupOf(fullLog, {
      timerPresets: [timerPreset],
      favoriteToolIds: ['meter', 'not-a-tool'],
    }),
    phone: phoneWith(),
    archivePhotos: sizes('one.jpg', 'two.jpg', 'stray.jpg'),
    mode: 'merge',
  });

  it('brings everything back as it was', () => {
    for (const key of COLLECTION_KEYS) {
      expect(plan.next[key].records).toEqual(fullLog[key]);
    }
    expect(plan.timerPresets.records).toEqual([timerPreset]);
    expect(plan.favoriteToolIds).toEqual(['meter']);
  });

  it('copies only the photos frames use, under their own names', () => {
    expect(plan.photos).toEqual([
      { from: 'one.jpg', to: 'one.jpg', size: 100 },
      { from: 'two.jpg', to: 'two.jpg', size: 100 },
    ]);
    expect(plan.summary.photos).toEqual({
      inBackup: 2,
      toCopy: 2,
      bytes: 200,
      missing: 0,
    });
    expect(plan.summary.frames).toEqual({ inBackup: 2, added: 2 });
  });

  it('changes nothing the second time', () => {
    const again = planImport({
      backup: backupOf(fullLog, {
        timerPresets: [timerPreset],
        favoriteToolIds: ['meter'],
      }),
      phone: {
        log: plan.next,
        timerPresets: plan.timerPresets,
        favoriteToolIds: plan.favoriteToolIds,
        photoFiles: sizes('one.jpg', 'two.jpg'),
      },
      archivePhotos: sizes('one.jpg', 'two.jpg'),
      mode: 'merge',
    });
    expect(again.hasChanges).toBe(false);
    expect(again.photos).toEqual([]);
    expect(again.summary.collections.rolls).toMatchObject({
      added: 0,
      same: 2,
    });
  });
});

describe('the same id on both sides', () => {
  const mine = roll('r', { notes: 'phone', updatedAt: later });
  const theirs = roll('r', { notes: 'backup' });
  const merge = (phoneRoll: JsonObject, backupRoll: JsonObject) =>
    planImport({
      backup: backupOf({ rolls: [backupRoll] }),
      phone: phoneWith({ rolls: [phoneRoll] }),
      archivePhotos: sizes(),
      mode: 'merge',
    });

  it('keeps whichever roll changed last', () => {
    expect(merge(mine, theirs).next.rolls.records).toEqual([mine]);
    expect(merge(mine, theirs).summary.collections.rolls.keptPhone).toBe(1);
    expect(merge(theirs, mine).next.rolls.records).toEqual([mine]);
    expect(merge(theirs, mine).summary.collections.rolls.updated).toBe(1);
  });

  it('keeps the phone when the dates are equal or make no sense', () => {
    const odd = { ...theirs, updatedAt: 'yesterday' };
    expect(
      merge({ ...mine, updatedAt: theirs.updatedAt ?? '' }, theirs).summary
        .collections.rolls.keptPhone
    ).toBe(1);
    expect(merge(mine, odd).next.rolls.records).toEqual([mine]);
    expect(merge(odd, mine).next.rolls.records).toEqual([mine]);
  });

  it('keeps the phone for gear, which has no change date', () => {
    const plan = planImport({
      backup: backupOf({ cameras: [camera('c', { notes: 'old' })] }),
      phone: phoneWith({ cameras: [camera('c', { notes: 'new' })] }),
      archivePhotos: sizes(),
      mode: 'merge',
    });
    expect(plan.next.cameras.records).toEqual([camera('c', { notes: 'new' })]);
    expect(plan.summary.collections.cameras.keptPhone).toBe(1);
    expect(plan.hasChanges).toBe(false);
  });

  it('does not see key order, empty fields or unlisted keys as a change', () => {
    const { id, ...rest } = theirs;
    const plan = merge(theirs, { ...rest, id, aNewKey: 1 });
    expect(plan.summary.collections.rolls.same).toBe(1);
    expect(plan.hasChanges).toBe(false);
  });
});

describe('photos', () => {
  const withPhoto = (id: string, file: string, capturedAt?: string) =>
    roll(id, { shots: [shot('s', { photo: photo(file, capturedAt) })] });

  it('never takes a name a file or another frame has', () => {
    const plan = planImport({
      backup: backupOf({
        rolls: [withPhoto('new1', 'A.jpg'), withPhoto('new2', 'A.jpg')],
      }),
      phone: phoneWith(
        { rolls: [withPhoto('mine', 'a.jpg', later)] },
        { photoFiles: sizes('a.jpg') }
      ),
      archivePhotos: sizes('A.jpg'),
      mode: 'merge',
    });
    const names = photoNames(plan.next.rolls.records);
    expect(names[0]).toBe('a.jpg');
    expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(3);
    expect(plan.photos.map((copy) => copy.to)).toEqual(names.slice(1));
    expect(plan.photos.map((copy) => copy.from)).toEqual(['A.jpg', 'A.jpg']);
  });

  it.each(['../../mmkv/dorkroom-film-log', '/etc/x', 'a/b.jpg', '', '.x'])(
    'gives the unsafe name "%s" a safe one',
    (file) => {
      const plan = planImport({
        backup: backupOf({ rolls: [withPhoto('r', file)] }),
        phone: phoneWith(),
        archivePhotos: sizes(file),
        mode: 'merge',
      });
      const name = nameOf(plan.next.rolls.records) ?? '';
      expect(isSafePhotoName(name)).toBe(true);
      expect(plan.photos).toEqual([{ from: file, to: name, size: 100 }]);
    }
  );

  it('keeps the frame and counts the photo when it is nowhere', () => {
    const plan = planImport({
      backup: backupOf({ rolls: [withPhoto('r', 'gone.jpg')] }),
      phone: phoneWith(),
      archivePhotos: sizes(),
      mode: 'merge',
    });
    expect(plan.next.rolls.records).toEqual([withPhoto('r', 'gone.jpg')]);
    expect(plan.summary.photos.missing).toBe(1);
  });

  it('a frame without its photo never shows another frame\u2019s', () => {
    const plan = planImport({
      backup: backupOf({ rolls: [withPhoto('r', 'a.jpg')] }),
      phone: phoneWith(
        { rolls: [withPhoto('mine', 'a.jpg', later)] },
        { photoFiles: sizes('a.jpg') }
      ),
      archivePhotos: sizes(),
      mode: 'merge',
    });
    expect(nameOf(plan.next.rolls.records, 1)).not.toBe('a.jpg');
  });

  it('come back to a log restored earlier without them', () => {
    const mine = withPhoto('r', 'renamed.jpg');
    const plan = planImport({
      backup: backupOf({ rolls: [withPhoto('r', 'a.jpg')] }),
      phone: phoneWith({ rolls: [mine] }),
      archivePhotos: sizes('a.jpg'),
      mode: 'merge',
    });
    expect(plan.summary.collections.rolls.same).toBe(1);
    expect(plan.next.rolls.records).toEqual([mine]);
    expect(plan.photos).toEqual([
      { from: 'a.jpg', to: 'renamed.jpg', size: 100 },
    ]);
    expect(plan.hasChanges).toBe(true);
  });

  it('of a roll the backup replaces are listed as dropped', () => {
    const plan = planImport({
      backup: backupOf({
        rolls: [{ ...withPhoto('r', 'b.jpg', later), updatedAt: later }],
      }),
      phone: phoneWith(
        { rolls: [withPhoto('r', 'a.jpg')] },
        { photoFiles: sizes('a.jpg') }
      ),
      archivePhotos: sizes('b.jpg'),
      mode: 'merge',
    });
    expect(plan.droppedPhotos).toEqual(['a.jpg']);
  });
});

describe('rolls in the camera', () => {
  it('keeps both, the phone\u2019s first, and says the camera is shared', () => {
    const mine = roll('mine', { status: 'active' });
    const plan = planImport({
      backup: backupOf({
        rolls: [roll('theirs', { status: 'active' })],
      }),
      phone: phoneWith({ rolls: [mine] }),
      archivePhotos: sizes(),
      mode: 'merge',
    });
    expect(plan.next.rolls.records.map((r) => [r.id, r.status])).toEqual([
      ['mine', 'active'],
      ['theirs', 'active'],
    ]);
    expect(plan.summary.sharedCameras).toBe(1);
  });
});

describe('brands and mounts the phone has under another id', () => {
  it('are not added twice, and gear follows to the phone\u2019s mount', () => {
    const at = '2026-05-01T10:00:00.000Z';
    const plan = planImport({
      backup: backupOf({
        cameras: [camera('c', { mountId: 'custom-mount-b' })],
        customBrands: [{ id: 'bb', name: 'zenobia', createdAt: at }],
        customMounts: [
          { id: 'custom-mount-b', name: 'PRAKTINA', createdAt: at },
        ],
      }),
      phone: phoneWith({
        customBrands: [{ id: 'bp', name: 'Zenobia', createdAt: at }],
        customMounts: [
          { id: 'custom-mount-p', name: 'Praktina', createdAt: at },
        ],
      }),
      archivePhotos: sizes(),
      mode: 'merge',
    });
    expect(plan.next.cameras.records[0]?.mountId).toBe('custom-mount-p');
    expect(plan.next.customMounts.records).toHaveLength(1);
    expect(plan.next.customBrands.records).toHaveLength(1);
  });
});

describe('unreadable records', () => {
  it('go to quarantine from both sides, each once', () => {
    const backup = backupOf(
      { rolls: [{ id: 'bad' }] },
      { quarantine: { rolls: ['{"carried":1}'] } }
    );
    const phone = phoneWith();
    phone.log.rolls.quarantine = ['{"mine":1}'];
    const input = { backup, archivePhotos: sizes(), mode: 'merge' } as const;
    const plan = planImport({ ...input, phone });
    expect(plan.next.rolls.quarantine).toEqual([
      '{"mine":1}',
      '{"carried":1}',
      '{"id":"bad"}',
    ]);
    expect(plan.summary.collections.rolls.damaged).toBe(1);
    const again = planImport({ ...input, phone: { ...phone, log: plan.next } });
    expect(again.hasChanges).toBe(false);
  });
});

describe('replacing', () => {
  const phone = phoneWith(
    {
      rolls: [
        roll('gone', { shots: [shot('s', { photo: photo('gone.jpg') })] }),
        roll('r2', { status: 'active', notes: 'newer', updatedAt: later }),
      ],
      cameras: [camera('only-here')],
    },
    {
      photoFiles: sizes('gone.jpg'),
      timerPresets: { records: [timerPreset], quarantine: [] },
      favoriteToolIds: ['border'],
    }
  );
  phone.log.rolls.quarantine = ['{"mine":1}'];
  const plan = planImport({
    backup: backupOf(fullLog, { favoriteToolIds: ['meter'] }),
    phone,
    archivePhotos: sizes('one.jpg', 'two.jpg'),
    mode: 'replace',
  });

  it('leaves exactly the backup\u2019s log', () => {
    expect(plan.next.rolls.records).toEqual(fullLog.rolls);
    expect(plan.next.cameras.records).toEqual(fullLog.cameras);
  });

  it('says what goes', () => {
    expect(plan.summary.removed).toEqual({ rolls: 1, frames: 1 });
    expect(plan.droppedPhotos).toEqual(['gone.jpg']);
  });

  it('never drops what could not be read, timer presets or favorites', () => {
    expect(plan.next.rolls.quarantine).toEqual(['{"mine":1}']);
    expect(plan.timerPresets.records).toEqual([timerPreset]);
    expect(plan.favoriteToolIds).toEqual(['border', 'meter']);
  });
});

it('commitLog stores what a snapshot then reads back', () => {
  const store = memoryStore(stored({ rolls: [roll('old')] }));
  const plan = planImport({
    backup: backupOf(fullLog),
    phone: phoneWith({ rolls: [roll('old')] }),
    archivePhotos: sizes('one.jpg', 'two.jpg'),
    mode: 'merge',
  });
  commitLog(store, plan.next);
  expect(snapshotLog(store)).toEqual(plan.next);
  expect(store.getString('schemaVersion')).toBe('1');
});
