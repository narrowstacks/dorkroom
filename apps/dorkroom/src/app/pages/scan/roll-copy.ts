import { formatAperture, formatShutterSpeed } from '@dorkroom/logic';
import type { LogFrame } from '../../lib/scan/film-log';
import type {
  FrameState,
  RollFrame,
  RollNotice,
  RollProblem,
} from './roll-session';
import { formatFileSize } from './scan-copy';

/** What the page says while it scans a whole roll. */

export const FRAME_STATES = {
  saved: 'Saved',
  downloaded: 'Downloaded',
  unsaved: 'Not saved',
  skipped: 'Skipped',
} satisfies Record<FrameState, string>;

const COUNT_ORDER = ['saved', 'downloaded', 'unsaved', 'skipped'] as const;

/** `24 saved, 1 not saved, 1 skipped`. */
export const summariseFrames = (frames: readonly RollFrame[]): string =>
  COUNT_ORDER.flatMap((state) => {
    const count = frames.filter((frame) => frame.state === state).length;
    return count > 0 ? [`${count} ${FRAME_STATES[state].toLowerCase()}`] : [];
  }).join(', ');

/** `3`, `3 and 4`, `3, 4 and 7`. */
const listed = (items: readonly (number | string)[]) =>
  items.length < 2
    ? String(items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

const counted = (count: number, one: string) =>
  `${count} ${one}${count === 1 ? '' : 's'}`;

/** What happened to a frame, and where its files are. */
export function describeFrame(
  { state, fileName, bytes, earlier }: RollFrame,
  isInTab: boolean
): string {
  const before =
    earlier.length > 0
      ? ` Scanned before as ${listed(earlier)}, which ${earlier.length === 1 ? 'is' : 'are'} still there.`
      : '';
  switch (state) {
    case 'saved':
      return `Saved as ${fileName}, ${formatFileSize(bytes)}.${before}`;
    case 'downloaded':
      return `Sent to your downloads as ${fileName}, ${formatFileSize(bytes)}.${before}`;
    case 'unsaved':
      return `Not saved${isInTab ? ' yet. The scan is still in this tab' : ', and the scan is gone. Scan it again'}.${before}`;
    case 'skipped':
      return 'Skipped. There is no scan of this frame.';
  }
}

const KEPT = 'The scan is safe in this tab until you close it.';

const PROBLEMS = {
  'save-denied': `The browser no longer lets this page write to the folder. ${KEPT} Choose the folder again to save it.`,
  'save-full': `The disk is full. ${KEPT} Free some space and try again, or choose a folder on another disk.`,
  'save-gone': `The folder is no longer there. ${KEPT} Choose another folder to save it.`,
  save: `The file could not be written. ${KEPT} Try again, or choose another folder.`,
  folder:
    'That folder could not be opened. Choose another one, such as a new folder inside Pictures.',
  read: 'The saved file could not be read back. It may have been moved, renamed or changed since. You can scan the frame again.',
  renumber:
    'The number was not changed, because the file could not be written again under its new name. It may have been moved or changed since, or the disk may be full.',
  'number-taken': 'Another frame has that number already. Choose a free one.',
  log: 'This is not a film log from the Dorkroom app. In the app, export the film log as JSON or a roll as CSV, then open that file here.',
  'log-large':
    'This file is too large to be a film log. In the app, export the film log as JSON or a roll as CSV, then open that file here.',
} satisfies Record<
  Exclude<RollProblem['kind'], 'rewrite' | 'rewrite-denied' | 'rewrite-full'>,
  string
>;

/** Why the last step did not work, and what to do about it. */
export function describeProblem(problem: RollProblem): string {
  if (!('frames' in problem)) return PROBLEMS[problem.kind];
  const { kind, frames, count } = problem;
  const still = `${frames.length === 1 ? 'Frame' : 'Frames'} ${listed(frames)} still ${frames.length === 1 ? 'has' : 'have'} the old details, including any location.`;
  const done = count > 0 ? ` ${counted(count, 'other file')} updated.` : '';
  switch (kind) {
    case 'rewrite-full':
      return `The disk is full, so the page stopped there. ${still}${done} Free some space, then try again.`;
    case 'rewrite-denied':
      return `The browser no longer lets this page write to the folder, so it stopped there. ${still}${done} Choose the folder again, then try again.`;
    case 'rewrite':
      return `${still} Their files may have been moved, renamed or changed since.${done}`;
  }
}

/** Where a problem belongs on the page, beside what caused it. */
export function placeOfProblem({
  kind,
}: RollProblem): 'stage' | 'frame' | 'files' | 'log' {
  switch (kind) {
    case 'read':
    case 'renumber':
    case 'number-taken':
      return 'frame';
    case 'rewrite':
    case 'rewrite-denied':
    case 'rewrite-full':
      return 'files';
    case 'log':
    case 'log-large':
      return 'log';
    default:
      return 'stage';
  }
}

/** What the last step did. */
export function describeNotice(notice: RollNotice): string {
  switch (notice.kind) {
    case 'saved':
      return `Frame ${notice.number} is saved as ${notice.fileName}.${notice.earlier ? ` The earlier file, ${notice.earlier}, is still there.` : ''}`;
    case 'downloaded':
      return `Frame ${notice.number} went to your downloads as ${notice.fileName}.${notice.earlier ? ` The earlier file, ${notice.earlier}, is still there, so the browser may add a number to this name.` : ''}`;
    case 'skipped':
      return `Frame ${notice.number} is skipped.`;
    case 'next':
      return `Next is frame ${notice.number}.`;
    case 'new-roll':
      return 'This is a new roll. Files already saved stay where they are.';
    case 'folder':
      return `Frames go to the folder ${notice.name}.`;
    case 'downloads':
      return 'Frames go to your downloads.';
    case 'renumbered':
      if (!notice.fileName) return `This is now frame ${notice.number}.`;
      return notice.renamed
        ? `This is now frame ${notice.number}, in ${notice.fileName}.`
        : `This is now frame ${notice.number} in the list. The earlier file keeps its old name.`;
    case 'rewritten':
      return `The details are now in ${counted(notice.count, 'saved file')}.${notice.left > 0 ? ` ${counted(notice.left, 'file')} out of reach, downloaded or from an earlier scan, ${notice.left === 1 ? 'keeps its' : 'keep their'} old details, including any location.` : ''}`;
    case 'log':
      return `The film log is open, with ${counted(notice.frames, 'frame')}.`;
    case 'log-rolls':
      return `The film log is open, with ${counted(notice.rolls, 'roll')}. Choose yours to fill in the card.`;
    case 'log-closed':
      return 'The film log is closed. Frames already saved keep their exposure. Locations are off.';
  }
}

/** What to say about the next frame after a notice, where it may have moved. */
export const namesNext = ({ kind }: RollNotice): boolean =>
  kind === 'saved' ||
  kind === 'downloaded' ||
  kind === 'skipped' ||
  kind === 'new-roll' ||
  kind === 'folder' ||
  kind === 'downloads';

/** `f/8, 1/125, 50mm f/1.8`: what the film log has for a frame. */
export function describeLogFrame(frame: LogFrame | undefined): string {
  if (!frame) return 'This frame is not in the film log.';
  const facts = [
    frame.aperture && formatAperture(frame.aperture),
    frame.shutterSeconds && formatShutterSpeed(frame.shutterSeconds),
    frame.lens,
    frame.takenAt?.local.slice(0, 16).replace('T', ' '),
  ].filter(Boolean);
  return facts.length > 0
    ? `Film log: ${facts.join(', ')}.`
    : 'The film log lists this frame without exposure details.';
}
