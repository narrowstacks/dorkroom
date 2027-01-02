import { describe, expect, it } from 'vitest';
import { memoryStore } from '@/test/backup-device';
import { photo, roll, shot, stored } from '@/test/backup-fixtures';
import { parseBackup, snapshotLog } from './backup-format';
import {
  backupDate,
  formatBytes,
  planRows,
  planWarnings,
  progressText,
  resultText,
  runFailureText,
  undoQuestion,
} from './backup-text';
import { type ImportMode, planImport } from './import-plan';

it.each([
  [0, '0 bytes'],
  [1, '1 byte'],
  [820_400, '820 KB'],
  [1_250_000, '1.3 MB'],
  [34_200_000, '34 MB'],
  [999_700_000, '1.0 GB'],
  [1_230_000_000, '1.2 GB'],
])('%d bytes read %s', (bytes, text) => {
  expect(formatBytes(bytes)).toBe(text);
});

it('leaves out a date it cannot read', () => {
  expect(backupDate('2027-01-02T12:00:00.000Z', 'en-US')).toBe('Jan 2, 2027');
  expect(backupDate('soon')).toBeUndefined();
  expect(backupDate(undefined)).toBeUndefined();
});

function example(mode: ImportMode) {
  const parsed = parseBackup(
    JSON.stringify({
      app: 'dorkroom',
      kind: 'film-log-backup',
      formatVersion: 1,
      schemaVersion: 1,
      collections: {
        rolls: [
          roll('new', {
            status: 'active',
            shots: [shot('a', { photo: photo('a.jpg') }), shot('b')],
          }),
          roll('same'),
          { id: 'bad' },
        ],
      },
    })
  );
  if (!parsed.ok) throw new Error(parsed.reason);
  const opened = {
    backup: parsed.backup,
    photos: new Map(),
    fromNewerApp: false,
  };
  const plan = planImport({
    backup: parsed.backup,
    phone: {
      log: snapshotLog(
        memoryStore(
          stored({
            rolls: [roll('same'), roll('mine', { status: 'active' })],
          })
        )
      ),
      timerPresets: { records: [], quarantine: [] },
      favoriteToolIds: [],
      photoFiles: new Map(),
    },
    archivePhotos: new Map(),
    mode,
  });
  return { opened, plan };
}

describe('the summary', () => {
  it('lists what a merge does', () => {
    const { opened, plan } = example('merge');
    expect(planRows(plan)).toEqual([
      { label: 'Rolls', detail: '1 new, 1 already here, 1 unreadable' },
      { label: 'Frames', detail: '2 in the backup, 2 in new rolls' },
      { label: 'Photos', detail: 'None to copy' },
    ]);
    expect(planWarnings(opened, plan)).toEqual([
      '1 record could not be read and will be skipped. Keep the backup file.',
      '1 photo is not in this file. Its frame is restored without it.',
      '1 camera will have more than one roll marked In camera. Mark the finished ones as shot.',
    ]);
  });

  it('says first what a replace removes', () => {
    const { opened, plan } = example('replace');
    expect(planWarnings(opened, plan)[0]).toBe(
      '1 roll on this phone, with 0 frames, is not in this backup and will be removed.'
    );
    expect(planRows(plan)[0]?.detail).toBe('2 in the backup, 1 unreadable');
  });
});

it('says what was restored', () => {
  const { plan } = example('merge');
  const result = { plan, damagedPhotos: 0, extrasFailed: false };
  expect(resultText(result)).toBe('1 roll restored.');
  expect(resultText({ ...result, extrasFailed: true })).toContain(
    'Restore the same backup again'
  );
  expect(resultText({ ...result, plan: example('replace').plan })).toBe(
    'The film log now holds the backup\u2019s 2 rolls.'
  );
});

it('warns before an undo that loses something', () => {
  const undo = { takenAt: '', mode: 'merge', rolls: 1 } as const;
  expect(undoQuestion({ ...undo, changedSince: false })).toBe(
    'The film log goes back to the 1 roll it had before.'
  );
  expect(undoQuestion({ ...undo, changedSince: true })).toContain('lost');
});

it('counts photos from one', () => {
  expect(progressText('backup', 0, 40)).toBe('Adding photo 1 of 40');
  expect(progressText('restore', 40, 40)).toBe('Copying photo 40 of 40');
  expect(progressText('restore', 0, 0)).toBe('Restoring');
});

it('says when a merge can bring a deleted frame back', () => {
  const { opened, plan } = example('merge');
  const { summary } = plan;
  const combined = { joined: 2, mayReturn: 1 };
  const changed = { ...plan, summary: { ...summary, combined } };
  expect(planWarnings(opened, changed)).toContain(
    '1 frame is only in the older copy of its roll. Merging keeps it, so a frame you deleted may come back.'
  );
  expect(planRows(changed)[1]?.detail).toBe(
    '2 in the backup, 2 in new rolls, 2 new in rolls already here'
  );
  expect(
    resultText({ plan: changed, damagedPhotos: 0, extrasFailed: false })
  ).toBe('1 roll restored. 2 frames added to rolls that were already here.');
});

it('never says the log is unchanged when a restore has yet to finish', () => {
  for (const failure of [
    'restore-unfinished',
    'undo-unfinished',
    'waiting',
  ] as const) {
    const text = runFailureText(failure);
    expect(text).toContain('will finish the next time Dorkroom opens');
    expect(text).not.toContain('unchanged');
  }
});
