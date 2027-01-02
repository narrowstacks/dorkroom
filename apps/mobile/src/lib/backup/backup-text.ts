import type { PerCollection } from '@/lib/film-log-collections';
// The words of the Back up and Restore screens. Pure, so they are tested.
import { frameCountLabel } from '@/lib/film-log-options';
import type {
  OpenedBackup,
  OpenFailure,
  RestoreResult,
  RunFailure,
  UndoInfo,
} from './backup-run';
import type { CollectionCounts, ImportMode, ImportPlan } from './import-plan';

const count = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;

/** "820 KB", "34 MB", "1.2 GB", in the decimal units phones show. */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return count(bytes, 'byte');
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1000;
  let unit = 0;
  while (value >= 999.5 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value < 9.95 && unit > 0 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

/** "Jan 2, 2027", or undefined when the date cannot be read. */
export function backupDate(
  iso: string | undefined,
  locale?: string
): string | undefined {
  const date = new Date(iso ?? '');
  return Number.isNaN(date.getTime())
    ? undefined
    : date.toLocaleDateString(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
}

export interface DetailRow {
  label: string;
  detail: string;
}

const LABELS = {
  rolls: 'Rolls',
  cameras: 'Cameras',
  lenses: 'Lenses',
  customFilms: 'Your own films',
  customBrands: 'Your own brands',
  customMounts: 'Your own mounts',
} satisfies PerCollection<string>;

const KEYS_IN_ORDER = [
  'rolls',
  'cameras',
  'lenses',
  'customFilms',
  'customBrands',
  'customMounts',
] as const;

function countsText(counts: CollectionCounts, hasDates: boolean): string {
  return [
    counts.added > 0 && `${counts.added} new`,
    counts.updated > 0 && `${counts.updated} newer in the backup`,
    counts.keptPhone > 0 &&
      (hasDates
        ? `${counts.keptPhone} newer on this phone, kept`
        : `${counts.keptPhone} different, this phone\u2019s kept`),
    counts.same > 0 && `${counts.same} already here`,
    counts.damaged > 0 && `${counts.damaged} unreadable`,
  ]
    .filter(Boolean)
    .join(', ');
}

/** What is in the backup, and what restoring does with it: one row each, only
 * for what it holds. */
export function planRows(plan: ImportPlan): DetailRow[] {
  const { summary, mode } = plan;
  const rows: DetailRow[] = [];
  for (const key of KEYS_IN_ORDER) {
    const counts = summary.collections[key];
    if (counts.inBackup + counts.damaged === 0) continue;
    rows.push({
      label: LABELS[key],
      detail:
        mode === 'merge'
          ? countsText(counts, key === 'rolls')
          : [
              `${counts.inBackup} in the backup`,
              counts.damaged > 0 && `${counts.damaged} unreadable`,
            ]
              .filter(Boolean)
              .join(', '),
    });
    if (key !== 'rolls') continue;
    const { frames, photos, combined } = summary;
    rows.push({
      label: 'Frames',
      detail:
        mode === 'merge'
          ? [
              `${frames.inBackup} in the backup`,
              `${frames.added} in new rolls`,
              combined.joined > 0 &&
                `${combined.joined} new in rolls already here`,
            ]
              .filter(Boolean)
              .join(', ')
          : `${frames.inBackup} in the backup`,
    });
    if (photos.inBackup > 0) {
      rows.push({
        label: 'Photos',
        detail:
          photos.toCopy > 0
            ? `${photos.toCopy} to copy, ${formatBytes(photos.bytes)}`
            : 'None to copy',
      });
    }
  }
  const presets = summary.timerPresets;
  if (presets.inBackup + presets.damaged > 0) {
    rows.push({ label: 'Timer presets', detail: countsText(presets, true) });
  }
  if (summary.favoritesAdded > 0) {
    rows.push({ label: 'Favorites', detail: `${summary.favoritesAdded} new` });
  }
  return rows;
}

/** What to know before restoring. */
export function planWarnings(opened: OpenedBackup, plan: ImportPlan): string[] {
  const { summary } = plan;
  const damaged =
    Object.values(summary.collections).reduce((n, c) => n + c.damaged, 0) +
    summary.timerPresets.damaged;
  const { removed, photos, sharedCameras } = summary;
  const { mayReturn } = summary.combined;
  const { renumbered } = opened.backup;
  const warnings: string[] = [];
  if (removed.rolls > 0) {
    warnings.push(
      `${count(removed.rolls, 'roll')} on this phone, with ${frameCountLabel(removed.frames)}, ${removed.rolls === 1 ? 'is' : 'are'} not in this backup and will be removed.`
    );
  }
  if (opened.fromNewerApp) {
    warnings.push(
      'This backup comes from a newer version of Dorkroom. Everything listed here can be restored, but details only the newer version knows may be lost. Update Dorkroom first if you can.'
    );
  }
  if (damaged > 0) {
    warnings.push(
      `${count(damaged, 'record')} could not be read and will be skipped. Keep the backup file.`
    );
  }
  if (photos.missing > 0) {
    warnings.push(
      `${count(photos.missing, 'photo')} ${photos.missing === 1 ? 'is' : 'are'} not in this file. ${photos.missing === 1 ? 'Its frame is' : 'Their frames are'} restored without ${photos.missing === 1 ? 'it' : 'them'}.`
    );
  }
  if (mayReturn > 0) {
    warnings.push(
      `${frameCountLabel(mayReturn)} ${mayReturn === 1 ? 'is' : 'are'} only in the older copy of ${mayReturn === 1 ? 'its' : 'their'} roll. Merging keeps ${mayReturn === 1 ? 'it' : 'them'}, so a frame you deleted may come back.`
    );
  }
  if (renumbered > 0) {
    warnings.push(
      `${count(renumbered, 'record')} had the same id as another one. Both are kept.`
    );
  }
  if (sharedCameras > 0) {
    warnings.push(
      `${count(sharedCameras, 'camera')} will have more than one roll marked In camera. Mark the finished ones as shot.`
    );
  }
  return warnings;
}

/** Under the Merge and Replace choice. */
export const MODE_NOTES = {
  merge:
    'Adds what is missing and keeps everything on this phone. Where a roll differs, its details come from the copy changed last, and the frames of both are kept.',
  replace:
    'Makes the film log match the backup. What is on this phone is saved first, so you can undo this. Timer presets and favorites are only added to.',
} satisfies Record<ImportMode, string>;

export const NOTHING_TO_RESTORE =
  'Everything in this backup is already on this phone.';

/** What the finished restore did, in one or two sentences. */
export function resultText({
  plan,
  damagedPhotos,
  extrasFailed,
}: RestoreResult): string {
  const { summary, mode } = plan;
  const { rolls } = summary.collections;
  const { joined } = summary.combined;
  const copied = summary.photos.toCopy - damagedPhotos;
  const withPhotos = copied > 0 ? ` and ${count(copied, 'photo')}` : '';
  const parts = [
    mode === 'replace'
      ? `The film log now holds the backup\u2019s ${count(rolls.inBackup, 'roll')}${withPhotos}.`
      : rolls.added + rolls.updated > 0
        ? `${count(rolls.added + rolls.updated, 'roll')}${withPhotos} restored.`
        : copied > 0
          ? `${count(copied, 'photo')} restored.`
          : 'The backup was merged.',
  ];
  if (joined > 0) {
    parts.push(
      `${frameCountLabel(joined)} added to rolls that were already here.`
    );
  }
  if (damagedPhotos > 0) {
    parts.push(
      `${count(damagedPhotos, 'photo')} in the backup ${damagedPhotos === 1 ? 'was' : 'were'} damaged and left out.`
    );
  }
  if (extrasFailed) {
    parts.push(
      'Timer presets and favorites could not be saved. Restore the same backup again to add them.'
    );
  }
  return parts.join(' ');
}

const OPEN_FAILURES = {
  'not-backup':
    'This file is not a Dorkroom backup. Choose the .zip file that Back up made, or an older film log export.',
  damaged:
    'This backup is damaged or incomplete, so nothing was restored. If you have another copy, try that one.',
  newer:
    'This backup was made by a newer version of Dorkroom. Update the app, then restore it again.',
  'too-large': 'This file is too large to be a film log backup.',
} satisfies Record<OpenFailure, string>;

export const openFailureText = (reason: OpenFailure): string =>
  OPEN_FAILURES[reason];

const unfinished = (what: string): string =>
  `${what} could not finish, most likely because this phone is full. Nothing is lost: it will finish the next time Dorkroom opens. Free some space, then close Dorkroom completely and open it again. Until then the film log may look incomplete and cannot be changed.`;

const RUN_FAILURES = {
  'read-only':
    'A newer version of Dorkroom saved this film log, so this version cannot change it. Update the app first.',
  'no-space':
    'There is not enough free space on this phone. Free some up, then try again.',
  'log-changed':
    'The film log changed while the photos were being copied, so nothing was restored. Try again.',
  'no-undo': 'There is no restore to undo.',
  'restore-unfinished': unfinished('The restore'),
  'undo-unfinished': unfinished('The undo'),
  waiting:
    'The last restore or undo has not finished. It will finish the next time Dorkroom opens: free some space on this phone, then close Dorkroom completely and open it again. Until then the film log cannot be changed.',
} satisfies Record<RunFailure, string>;

export const runFailureText = (failure: RunFailure): string =>
  RUN_FAILURES[failure];

/** The question before Undo. */
export function undoQuestion(undo: UndoInfo): string {
  const back = `The film log goes back to the ${count(undo.rolls, 'roll')} it had before.`;
  return undo.changedSince
    ? `${back} Anything you have logged or changed since the restore will be lost.`
    : back;
}

/**
 * The name of a folder picked on Android, from its address. Only the phone's
 * own storage puts the path in there ("primary:Documents/Backups"); other
 * apps' addresses hold codes, and the top of the storage has no name.
 */
export function folderName(uri: string): string | undefined {
  const path =
    /^content:\/\/com\.android\.externalstorage\.documents\/(?:.*\/)?(?:tree|document)\/([^/]+)\/?$/.exec(
      uri
    )?.[1];
  if (path === undefined) return undefined;
  try {
    const inStorage = decodeURIComponent(path).replace(/^[^:]*:/, '');
    return inStorage.split('/').pop() || undefined;
  } catch {
    return undefined;
  }
}

/** Where the finished backup was saved; `folder` only when it has a name. */
export interface SavedBackup {
  folder: string | undefined;
}

/** The finished backup: what to do with it, or where it went. */
export function backupDoneText(
  bytes: number,
  saved: SavedBackup | undefined
): string {
  const size = formatBytes(bytes);
  if (saved === undefined) {
    return `Backup ready, ${size}. Save it somewhere before you leave this screen.`;
  }
  return saved.folder === undefined
    ? `Backup saved in the folder you chose, ${size}.`
    : `Backup saved in the folder \u201c${saved.folder}\u201d, ${size}.`;
}

/** "Adding photo 3 of 40", or a plain line when there are none. */
export function progressText(
  action: 'backup' | 'restore',
  done: number,
  total: number
): string {
  if (total === 0) {
    return action === 'backup' ? 'Writing the backup' : 'Restoring';
  }
  const verb = action === 'backup' ? 'Adding' : 'Copying';
  return `${verb} photo ${Math.min(done + 1, total)} of ${total}`;
}
