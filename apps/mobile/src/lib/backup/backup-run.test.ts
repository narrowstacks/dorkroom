import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { markReadOnly } from '@/lib/stored-collection';
import {
  type MemoryDevice,
  memoryDevice,
  sourceOf,
  utf8,
} from '@/test/backup-device';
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
  BackupRunError,
  cleanUpInterruptedRestore,
  getUndo,
  openBackup,
  type OpenedBackup,
  planRestore,
  readPhone,
  type RestoreResult,
  runBackup,
  runRestore,
  undoRestore,
} from './backup-run';
import { finishPendingCommit } from './journal';

const jpeg = (seed: number): Uint8Array =>
  Uint8Array.from({ length: 3000 }, (_, i) => (i * seed + (i >> 7)) & 255);
const one = jpeg(3);
const two = jpeg(5);

const oldPhone = (): MemoryDevice => {
  const device = memoryDevice(stored(fullLog), {
    'one.jpg': one,
    'two.jpg': two,
  });
  device.timerPresets.write({ records: [timerPreset], quarantine: [] });
  device.favorites.write(['meter', 'border']);
  return device;
};

async function backupBytes(
  device: MemoryDevice,
  includePhotos = true
): Promise<Uint8Array> {
  const made = await runBackup(device, includePhotos);
  return device.scratch.files.get(made.fileName) ?? new Uint8Array(0);
}

async function open(
  bytes: Uint8Array,
  device: MemoryDevice
): Promise<OpenedBackup> {
  const result = await openBackup(
    sourceOf(bytes),
    async () => new TextDecoder().decode(bytes),
    device
  );
  if (!result.ok) throw new Error(result.reason);
  return result.opened;
}

const restore = async (
  bytes: Uint8Array,
  device: MemoryDevice,
  mode: 'merge' | 'replace' = 'merge'
) => runRestore(await open(bytes, device), sourceOf(bytes), mode, device);

/** Everything a person would call their data. */
const contents = (device: MemoryDevice) => ({
  log: Object.fromEntries(device.log.values),
  photos: new Map(device.photos.files),
  presets: device.timerPresets.read(),
  favorites: device.favorites.read(),
});

describe('a new phone', () => {
  it('gets the whole log, photos, presets and favorites back', async () => {
    const from = oldPhone();
    const to = memoryDevice({ schemaVersion: '1' });
    const result = await restore(await backupBytes(from), to);
    expect(result).toMatchObject({ damagedPhotos: 0, extrasFailed: false });
    const { photoFiles, ...state } = readPhone(to);
    const { photoFiles: theirs, ...expected } = readPhone(from);
    expect(state).toEqual(expected);
    expect(photoFiles).toEqual(theirs);
    expect(Buffer.compare(to.photos.files.get('one.jpg') ?? one, one)).toBe(0);
    expect([...to.scratch.files.keys()]).toEqual([]);
    expect([...to.safety.files.keys()]).toEqual(['before-last-restore.json']);
  });

  it('stays as it is when the same backup is restored again', async () => {
    const bytes = await backupBytes(oldPhone());
    const to = memoryDevice();
    await restore(bytes, to);
    const first = contents(to);
    const again = await restore(bytes, to);
    expect(again.plan.hasChanges).toBe(false);
    expect(contents(to)).toEqual(first);
  });

  it('gets the photos from a second restore if the first had none', async () => {
    const from = oldPhone();
    const to = memoryDevice();
    const first = await restore(await backupBytes(from, false), to);
    expect(first.plan.summary.photos.missing).toBe(2);
    expect(to.photos.files.size).toBe(0);
    await restore(await backupBytes(from), to);
    expect([...to.photos.files.keys()].sort()).toEqual(['one.jpg', 'two.jpg']);
  });

  it('accepts the backup unpacked and zipped again by a computer', async () => {
    const files = unzipSync(await backupBytes(oldPhone()));
    const again = zipSync({
      '__MACOSX/log/film-log.json': strToU8('junk'),
      ...Object.fromEntries(
        Object.entries(files).map(([name, bytes]) => [`My log/${name}`, bytes])
      ),
    });
    const to = memoryDevice();
    await restore(again, to);
    expect([...to.photos.files.keys()].sort()).toEqual(['one.jpg', 'two.jpg']);
  });

  it('accepts the JSON alone', async () => {
    const json = unzipSync(await backupBytes(oldPhone()))['film-log.json'];
    const to = memoryDevice();
    const { plan } = await restore(json ?? new Uint8Array(0), to);
    expect(plan.summary.collections.rolls.added).toBe(2);
    expect(plan.summary.photos.missing).toBe(2);
  });
});

describe('opening a file', () => {
  const reason = async (bytes: Uint8Array): Promise<string> => {
    const device = memoryDevice();
    const result = await openBackup(
      sourceOf(bytes),
      async () => new TextDecoder('utf-8', { fatal: true }).decode(bytes),
      device
    );
    expect(device.scratch.files.size).toBe(0);
    return result.ok ? 'ok' : result.reason;
  };

  it('tells a wrong file from a broken one', async () => {
    const backup = await backupBytes(oldPhone());
    expect(await reason(utf8('shopping list'))).toBe('not-backup');
    expect(await reason(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      'not-backup'
    );
    expect(await reason(zipSync({ 'a.txt': utf8('a') }))).toBe('not-backup');
    expect(await reason(backup.subarray(0, backup.length - 50))).toBe(
      'damaged'
    );
    expect(await reason(zipSync({ 'film-log.json': utf8('{"app"') }))).toBe(
      'not-backup'
    );
  });

  it('refuses a document no log could be that large', async () => {
    const bomb = zipSync({ 'film-log.json': new Uint8Array(65 * 1024 * 1024) });
    expect(bomb.length).toBeLessThan(100_000);
    expect(await reason(bomb)).toBe('too-large');
  });

  it('says when a newer app made it', async () => {
    const from = oldPhone();
    from.appVersion = '2027.3.1';
    const opened = await open(await backupBytes(from), memoryDevice());
    expect(opened.fromNewerApp).toBe(true);
    from.appVersion = '2026.9.30';
    const older = await open(await backupBytes(from), memoryDevice());
    expect(older.fromNewerApp).toBe(false);
  });
});

describe('a photo damaged in the archive', () => {
  it('costs only itself', async () => {
    const bytes = await backupBytes(oldPhone());
    // The last bytes before the directory belong to the second photo.
    const at = bytes.length - 1000;
    bytes[at] = (bytes[at] ?? 0) ^ 0xff;
    const to = memoryDevice();
    const result = await restore(bytes, to);
    expect(result.damagedPhotos).toBe(1);
    expect([...to.photos.files.keys()]).toEqual(['one.jpg']);
    expect(readPhone(to).log.rolls.records).toHaveLength(2);
  });
});

/** A phone with a log of its own, to restore over. */
const busyPhone = (): MemoryDevice =>
  memoryDevice(
    stored({
      rolls: [
        roll('mine', { shots: [shot('s', { photo: photo('mine.jpg') })] }),
      ],
      cameras: [camera('cam9')],
    }),
    { 'mine.jpg': jpeg(7) }
  );

describe('a restore that does not finish', () => {
  it('leaves everything as it was when the disk fills at any write', async () => {
    const bytes = await backupBytes(oldPhone());
    for (const mode of ['merge', 'replace'] as const) {
      let completed = false;
      for (let failAt = 0; !completed; failAt += 1) {
        const device = busyPhone();
        const opened = await open(bytes, device);
        const before = contents(device);
        let writes = 0;
        const maybeFail = (): void => {
          writes += 1;
          // One failure, as when a little room is left for smaller writes.
          if (writes === failAt + 1) throw new Error('disk full');
        };
        device.photos.beforeWrite = maybeFail;
        device.safety.beforeWrite = maybeFail;
        device.log.beforeSet = maybeFail;
        try {
          await runRestore(opened, sourceOf(bytes), mode, device);
          completed = true;
        } catch (error) {
          expect(String(error)).toContain('disk full');
          expect(contents(device)).toEqual(before);
          expect(device.safety.files.size).toBe(0);
        }
        expect(failAt).toBeLessThan(100);
      }
    }
  });

  it('is complete or never begun when the app is closed at any write', async () => {
    const bytes = await backupBytes(oldPhone());
    const outcomes = new Set<string>();
    let completed = false;
    for (let closeAt = 0; !completed; closeAt += 1) {
      const device = busyPhone();
      const opened = await open(bytes, device);
      const before = contents(device);
      let writes = 0;
      let closed = false;
      const maybeClose = (): void => {
        if (closed || writes === closeAt) {
          closed = true;
          throw new Error('closed');
        }
        writes += 1;
      };
      device.photos.beforeWrite = maybeClose;
      device.safety.beforeWrite = maybeClose;
      device.log.beforeSet = maybeClose;
      // A closed app deletes nothing either.
      const { photos, safety, log } = device;
      const keep = {
        photos: photos.remove,
        safety: safety.remove,
        log: log.remove,
      };
      photos.remove = (name) => void (closed || keep.photos(name));
      safety.remove = (name) => void (closed || keep.safety(name));
      log.remove = (key) => !closed && keep.log(key);
      try {
        await runRestore(opened, sourceOf(bytes), 'replace', device);
        completed = true;
      } catch {
        // Opening the app again.
      }
      const reopened = memoryDevice();
      reopened.log.values = new Map(log.values);
      const next: MemoryDevice = { ...reopened, photos, safety };
      for (const [key, value] of log.values) next.log.set(key, value);
      closed = false;
      writes = Number.NEGATIVE_INFINITY;
      finishPendingCommit(next.log);
      await cleanUpInterruptedRestore(next);
      const ids = readPhone(next)
        .log.rolls.records.map((r) => r.id)
        .join();
      outcomes.add(ids);
      if (ids === 'mine') {
        expect(contents(next)).toEqual(before);
        expect(safety.files.size).toBe(0);
      } else {
        expect(ids).toBe('r1,r2');
        expect(photos.files.size).toBe(3);
        expect(safety.files.has('before-last-restore.json')).toBe(true);
      }
      expect(safety.files.has('restore-in-progress.json')).toBe(false);
      expect(closeAt).toBeLessThan(100);
    }
    expect([...outcomes].sort()).toEqual(['mine', 'r1,r2']);
  });

  it('cancels without a trace', async () => {
    const bytes = await backupBytes(oldPhone());
    const device = busyPhone();
    const before = contents(device);
    const controller = new AbortController();
    await expect(
      runRestore(await open(bytes, device), sourceOf(bytes), 'merge', device, {
        signal: controller.signal,
        onProgress: ({ photosDone }) => {
          if (photosDone === 1) controller.abort();
        },
      })
    ).rejects.toThrow('Canceled');
    expect(contents(device)).toEqual(before);
    expect(device.safety.files.size).toBe(0);
  });

  it('stops when a frame is logged while photos are copied', async () => {
    const bytes = await backupBytes(oldPhone());
    const device = busyPhone();
    const logged = JSON.stringify([roll('mine', { notes: 'just now' })]);
    await expect(
      runRestore(await open(bytes, device), sourceOf(bytes), 'merge', device, {
        onProgress: () => void device.log.values.set('rolls', logged),
      })
    ).rejects.toMatchObject({ failure: 'log-changed' });
    expect(device.log.getString('rolls')).toBe(logged);
    expect([...device.photos.files.keys()]).toEqual(['mine.jpg']);
  });

  it('is refused on a read-only log or without room', async () => {
    const bytes = await backupBytes(oldPhone());
    const full = busyPhone();
    full.freeBytes = () => 1000;
    await expect(restore(bytes, full)).rejects.toMatchObject({
      failure: 'no-space',
    });
    const newer = busyPhone();
    const before = contents(newer);
    markReadOnly(newer.log);
    await expect(restore(bytes, newer)).rejects.toMatchObject({
      failure: 'read-only',
    });
    expect(contents(newer)).toEqual(before);
  });
});

describe('undo', () => {
  it('leaves the kept photos alone in a log a newer version saved', async () => {
    const device = busyPhone();
    await restore(await backupBytes(oldPhone()), device, 'replace');
    markReadOnly(device.log);
    device.now = () => new Date('2028-01-02T12:00:00.000Z');
    expect(await getUndo(device)).toBeUndefined();
    expect(device.photos.files.has('mine.jpg')).toBe(true);
  });

  it.each(['merge', 'replace'] as const)(
    'puts everything back after a %s',
    async (mode) => {
      const device = busyPhone();
      const before = readPhone(device);
      await restore(await backupBytes(oldPhone()), device, mode);
      // A replaced log's photos wait for the undo.
      expect(device.photos.files.has('mine.jpg')).toBe(true);
      expect(await getUndo(device)).toEqual({
        takenAt: '2027-01-02T12:00:00.000Z',
        mode,
        rolls: 1,
        changedSince: false,
      });
      await undoRestore(device);
      expect(readPhone(device)).toEqual(before);
      expect(await getUndo(device)).toBeUndefined();
    }
  );

  it('says when the log has changed since', async () => {
    const device = busyPhone();
    await restore(await backupBytes(oldPhone()), device);
    device.log.set('rolls', '[]');
    expect((await getUndo(device))?.changedSince).toBe(true);
  });

  it('is forgotten after 30 days, with the photos kept for it', async () => {
    const device = busyPhone();
    await restore(await backupBytes(oldPhone()), device, 'replace');
    device.now = () => new Date('2027-02-02T12:00:00.000Z');
    expect(await getUndo(device)).toBeUndefined();
    expect([...device.photos.files.keys()].sort()).toEqual([
      'one.jpg',
      'two.jpg',
    ]);
    await expect(undoRestore(device)).rejects.toMatchObject({
      failure: 'no-undo',
    });
  });

  it('covers only the last restore, whose leftovers then go', async () => {
    const device = busyPhone();
    await restore(await backupBytes(oldPhone()), device, 'replace');
    const second = memoryDevice(stored({ rolls: [roll('third')] }));
    await restore(await backupBytes(second), device, 'replace');
    expect(device.photos.files.has('mine.jpg')).toBe(false);
    await undoRestore(device);
    expect(readPhone(device).log.rolls.records.map((r) => r.id)).toEqual([
      'r1',
      'r2',
    ]);
    expect(device.photos.files.size).toBe(2);
  });
});

it('a backup taken without room or canceled leaves no file', async () => {
  const device = oldPhone();
  device.freeBytes = () => 1000;
  await expect(runBackup(device, true)).rejects.toMatchObject({
    failure: 'no-space',
  });
  device.freeBytes = () => 1e12;
  const controller = new AbortController();
  await expect(
    runBackup(device, true, {
      signal: controller.signal,
      onProgress: () => controller.abort(),
    })
  ).rejects.toThrow('Canceled');
  expect(device.scratch.files.size).toBe(0);
});

it('planRestore counts against the phone as it is now', async () => {
  const device = busyPhone();
  const opened = await open(await backupBytes(oldPhone()), device);
  const phone = readPhone(device);
  expect(planRestore(opened, 'replace', phone).summary.removed).toEqual({
    rolls: 1,
    frames: 1,
  });
  expect(planRestore(opened, 'merge', phone).summary.removed.rolls).toBe(0);
});

describe('a full disk', () => {
  /** Fails the given writes, counted from 0, and the removals of store keys
   * that fall between them. */
  function fillDisk(device: MemoryDevice, isFull: (write: number) => boolean) {
    let writes = 0;
    const write = (): void => {
      writes += 1;
      if (isFull(writes - 1)) throw new Error('disk full');
    };
    device.photos.beforeWrite = write;
    device.safety.beforeWrite = write;
    device.log.beforeSet = write;
    const remove = device.log.remove;
    device.log.remove = (key) => !isFull(writes) && remove(key);
    return { writes: () => writes };
  }

  /** The app started again, with room on the disk. */
  async function reopen(device: MemoryDevice): Promise<MemoryDevice> {
    const fresh = memoryDevice(Object.fromEntries(device.log.values));
    device.photos.beforeWrite = () => {};
    device.safety.beforeWrite = () => {};
    const next = { ...device, log: fresh.log };
    finishPendingCommit(next.log);
    await cleanUpInterruptedRestore(next);
    return next;
  }

  /** How a run ended: 'none', the `RunFailure`, or the error as text. */
  async function outcomeOf(run: Promise<RestoreResult | void>) {
    try {
      await run;
      return 'none';
    } catch (error) {
      return error instanceof BackupRunError ? error.failure : String(error);
    }
  }

  const dataOf = (device: MemoryDevice) => {
    const { photoFiles, ...state } = readPhone(device);
    return { ...state, photos: [...photoFiles].sort() };
  };

  /** Every run of failing writes: where it starts and how long it lasts. */
  async function everyOutage(
    writesNeeded: number,
    attempt: (isFull: (write: number) => boolean) => Promise<string>
  ): Promise<Set<string>> {
    const outcomes = new Set<string>();
    for (let from = 0; from < writesNeeded; from += 1) {
      for (const length of [1, 2, 3, 5, 8, 13, Infinity]) {
        outcomes.add(await attempt((n) => n >= from && n < from + length));
      }
    }
    return outcomes;
  }

  it.each(['merge', 'replace'] as const)(
    'leaves a %s undone, or finishes it at the next start',
    async (mode) => {
      const bytes = await backupBytes(oldPhone());
      const whole = busyPhone();
      const { writes } = fillDisk(whole, () => false);
      await restore(bytes, whole, mode);
      const expected = dataOf(whole);
      const original = dataOf(busyPhone());

      const outcomes = await everyOutage(writes(), async (isFull) => {
        const device = busyPhone();
        const opened = await open(bytes, device);
        const before = contents(device);
        fillDisk(device, isFull);
        const failure = await outcomeOf(
          runRestore(opened, sourceOf(bytes), mode, device)
        );
        if (failure === 'none') {
          expect(dataOf(device)).toEqual(expected);
          return 'done';
        }
        if (failure !== 'restore-unfinished') {
          expect(failure).toContain('disk full');
          expect(contents(device)).toEqual(before);
          expect(device.safety.files.size).toBe(0);
          return 'unchanged';
        }
        // A backup made meanwhile holds the log as it will be.
        expect(readPhone(device).log).toEqual(expected.log);
        await expect(
          runRestore(opened, sourceOf(bytes), mode, device)
        ).rejects.toMatchObject({ failure: 'waiting' });
        await expect(undoRestore(device)).rejects.toMatchObject({
          failure: 'waiting',
        });
        const next = await reopen(device);
        expect(dataOf(next)).toEqual(expected);
        expect((await getUndo(next))?.changedSince).toBe(false);
        await undoRestore(next);
        expect(dataOf(next)).toEqual(original);
        expect(next.safety.files.size).toBe(0);
        return 'finished later';
      });
      expect([...outcomes].sort()).toEqual(['finished later', 'unchanged']);
    }
  );

  it('leaves an undo undone, or finishes it at the next start', async () => {
    const bytes = await backupBytes(oldPhone());
    const restored = async (): Promise<MemoryDevice> => {
      const device = busyPhone();
      await restore(bytes, device, 'replace');
      return device;
    };
    const original = dataOf(busyPhone());
    const whole = await restored();
    const { writes } = fillDisk(whole, () => false);
    await undoRestore(whole);
    expect(dataOf(whole)).toEqual(original);

    const outcomes = await everyOutage(writes(), async (isFull) => {
      const device = await restored();
      const before = contents(device);
      fillDisk(device, isFull);
      const failure = await outcomeOf(undoRestore(device));
      if (failure === 'none') {
        expect(dataOf(device)).toEqual(original);
        return 'done';
      }
      if (failure !== 'undo-unfinished') {
        expect(contents(device)).toEqual(before);
        expect([...device.safety.files.keys()]).toEqual([
          'before-last-restore.json',
        ]);
        return 'unchanged';
      }
      const next = await reopen(device);
      expect(dataOf(next)).toEqual(original);
      expect(next.safety.files.size).toBe(0);
      return 'finished later';
    });
    expect([...outcomes].sort()).toEqual(['finished later', 'unchanged']);
  });

  it('keeps a timer preset added before the restore finished', async () => {
    const device = busyPhone();
    const opened = await open(await backupBytes(oldPhone()), device);
    const bytes = await backupBytes(oldPhone());
    let full = false;
    fillDisk(device, () => full);
    const { beforeSet } = device.log;
    device.log.beforeSet = (key) => {
      full ||= key === 'rolls';
      beforeSet(key);
    };
    await expect(
      runRestore(opened, sourceOf(bytes), 'merge', device)
    ).rejects.toMatchObject({ failure: 'restore-unfinished' });
    const added = { ...timerPreset, id: 'p2', name: 'Just now' };
    device.timerPresets.write({ records: [added], quarantine: [] });
    full = false;
    const next = await reopen(device);
    expect(next.timerPresets.read().records).toEqual([added, timerPreset]);
    expect(next.favorites.read()).toEqual(['meter', 'border']);
  });
});

it('a backup of a log a newer version saved says so', async () => {
  const device = memoryDevice({ ...stored(fullLog), schemaVersion: '7' });
  markReadOnly(device.log);
  const bytes = await backupBytes(device);
  const result = await openBackup(
    sourceOf(bytes),
    async () => '',
    memoryDevice()
  );
  expect(result).toEqual({ ok: false, reason: 'newer' });
});

it('undoing a merge of two versions of a roll puts back the phone\u2019s', async () => {
  const device = busyPhone();
  const before = readPhone(device);
  const other = memoryDevice(
    stored({
      rolls: [
        roll('mine', {
          updatedAt: '2026-06-01T10:00:00.000Z',
          shots: [shot('t', { photo: photo('mine.jpg', '2026-06-01') }), null],
        }),
      ],
    }),
    { 'mine.jpg': jpeg(9) }
  );
  const { plan } = await restore(await backupBytes(other), device);
  expect(plan.next.rolls.records[0]?.shots).toHaveLength(3);
  expect(device.photos.files.size).toBe(2);
  await undoRestore(device);
  expect(readPhone(device)).toEqual(before);
});
