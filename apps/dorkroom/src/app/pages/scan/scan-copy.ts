import { formatAperture, formatShutterSpeed } from '@dorkroom/logic';
import type { LogFrame } from '../../lib/scan/film-log';
import type {
  DustReport,
  ScanPhase,
  ScanProgress,
} from '../../lib/scanner/types';
import type {
  FrameState,
  RollFrame,
  RollNotice,
  RollProblem,
} from './roll-session';
import type { ScanJob, ScanProblem } from './scan-session';

/** A 35mm frame, in inches. */
const FRAME = { width: 36 / 25.4, height: 24 / 25.4 };

/** Pixels per inch of a print that looks sharp in the hand. */
const PRINT_PPI = 300;

const BYTES_PER_PIXEL = 6;

const TIERS = [
  {
    upTo: 600,
    label: 'Quick look',
    use: 'Check framing and pick the keepers.',
  },
  { upTo: 900, label: 'Web', use: 'Sharing online.' },
  { upTo: 1200, label: 'Snapshots', use: 'Small prints and larger screens.' },
  {
    upTo: 1800,
    label: 'Small prints',
    use: 'Postcards and small enlargements.',
  },
  {
    upTo: 3600,
    label: 'Full detail',
    use: 'Archiving, editing and larger prints.',
  },
] as const;

export interface ResolutionInfo {
  label: string;
  use: string;
  width: number;
  height: number;
  /** `104 MB`, for a 16-bit TIFF. */
  fileSize: string;
  /** The largest sharp print, `17 × 11 in`. */
  print: string;
}

export function formatFileSize(bytes: number): string {
  const megabytes = bytes / 1_000_000;
  return `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB`;
}

/** What a resolution gives for a 36 x 24 mm frame. */
export function describeResolution(dpi: number): ResolutionInfo {
  const tier = TIERS.find(({ upTo }) => dpi <= upTo) ?? {
    label: 'Largest file',
    use: 'Very large prints. The slowest scan.',
  };
  const width = Math.round(FRAME.width * dpi);
  const height = Math.round(FRAME.height * dpi);
  const inches = (px: number) => String(Math.round((px / PRINT_PPI) * 2) / 2);
  return {
    label: tier.label,
    use: tier.use,
    width,
    height,
    fileSize: formatFileSize(width * height * BYTES_PER_PIXEL),
    print: `${inches(width)} × ${inches(height)} in`,
  };
}

const PHASE_LABELS = {
  starting: 'Waking the scanner',
  calibrating: 'Measuring the lamp',
  moving: 'Moving to the frame',
  scanning: 'Scanning',
  returning: 'Sending the carriage home',
  infrared: 'Pass 2 of 2: looking for dust',
  cleaning: 'Removing dust',
} satisfies Record<ScanPhase, string>;

/** What the scanner is doing, in a few words. */
export function describeJob({
  progress: { phase },
  cancelling,
  twoPasses,
}: ScanJob): string {
  if (cancelling === 'dust') return 'Skipping dust removal';
  if (cancelling) return 'Cancelling';
  return twoPasses && phase === 'scanning'
    ? 'Pass 1 of 2: scanning'
    : PHASE_LABELS[phase];
}

/** True until a pass has its first picture lines. Only a scan that has begun
 *  can be stopped, so a cancel waits this out. */
const isPreparing = ({ phase, fraction }: ScanProgress) =>
  phase === 'starting' ||
  phase === 'calibrating' ||
  phase === 'moving' ||
  (phase === 'infrared' && fraction === null);

/** What to do, or expect, while the scanner works. */
export function adviseDuring(
  { progress, cancelling }: ScanJob,
  isDemo: boolean
): string {
  if (isDemo) {
    return cancelling
      ? 'The recording is stopping.'
      : 'Sped up. A real scan takes longer.';
  }
  if (progress.phase === 'cleaning') {
    return cancelling
      ? 'The scan is kept as it is.'
      : 'The scanner is done. This part runs on your computer.';
  }
  if (cancelling) {
    return isPreparing(progress)
      ? 'The scanner has to finish measuring its lamp first, about half a minute. Then the carriage goes home. Leave the scanner on until it stops, unless it grinds or stalls.'
      : 'The carriage is going home. Leave the scanner on until it stops, unless it grinds or stalls.';
  }
  const stay =
    'Leave the holder where it is. If the scanner grinds or stalls, switch it off.';
  return isPreparing(progress)
    ? `This can take about half a minute. ${stay}`
    : stay;
}

export const PROBLEM_MESSAGES = {
  'picker-closed':
    'No scanner was chosen. If yours was not in the list, check that it is switched on and plugged straight into the computer, then try again.',
  'access-denied':
    'Something else has hold of the scanner. Close SilverFast or any other scanning program, then connect again. On Windows, the scanner also needs the WinUSB driver, and on Linux a udev rule: see Before you connect.',
  disconnected:
    'The connection to the scanner was lost, and the film carriage may have stopped part way. Check the cable, switch the scanner off and on, then connect again.',
  'no-answer':
    'The scanner did not answer. Switch it off and on, then connect again.',
  'unexpected-answer':
    'The scanner answered in a way this page does not know, so it stopped there. Switch the scanner off and on, then connect again.',
  calibration:
    'The scanner could not measure its lamp. Check that nothing covers the light, switch the scanner off and on, connect again, then scan.',
  'not-home':
    'The film carriage is not at its start position. Switch the scanner off and on, then connect it again.',
  failed:
    'Something went wrong. Switch the scanner off and on, then connect again. If it happens again, try a lower resolution or close other tabs to free memory.',
  dust: 'The scan is good, but the second pass for dust went wrong, so dust was not removed. Switch the scanner off and on, then connect again before the next scan.',
  rotate:
    'The scan could not be rotated, most likely for lack of memory. Close other tabs and try again.',
} satisfies Record<ScanProblem, string>;

export const OUTCOME_MESSAGES = {
  finished: 'Scan finished',
  cancelled: 'Scan cancelled',
} as const;

const DUST_PROBLEMS = {
  'infrared-pass': 'Dust was not removed from this scan.',
  cleaning:
    'The scan is good, but dust could not be removed, most likely for lack of memory. Close other tabs or try a lower resolution.',
  stopped: 'You skipped dust removal, so this is the scan without it.',
} satisfies Record<NonNullable<DustReport['problem']>, string>;

/** What dust removal did to a scan. */
export function describeDust({
  repaired,
  skipped,
  problem,
}: DustReport): string {
  if (problem) return DUST_PROBLEMS[problem];
  if (skipped) {
    return 'Dust removal was skipped. This film blocks infrared, as black and white silver film and Kodachrome do.';
  }
  return repaired === 0
    ? 'The infrared pass found no dust to remove.'
    : 'Dust and scratches that the infrared pass found were removed.';
}

export const FRAME_STATES = {
  saved: 'Saved',
  downloaded: 'Downloaded',
  unsaved: 'Not saved',
  skipped: 'Skipped',
} satisfies Record<FrameState, string>;

/** What happened to a frame, and its file. */
export function describeFrame({ state, fileName, bytes }: RollFrame): string {
  switch (state) {
    case 'saved':
      return `Saved as ${fileName}, ${formatFileSize(bytes)}.`;
    case 'downloaded':
      return `Sent to your downloads as ${fileName}, ${formatFileSize(bytes)}.`;
    case 'unsaved':
      return 'Not saved yet. The scan is still in this tab.';
    case 'skipped':
      return 'Skipped. There is no scan of this frame.';
  }
}

const KEPT = 'The scan is safe in this tab until you close it.';

export const ROLL_PROBLEMS = {
  'save-denied': `The browser no longer lets this page write to the folder. ${KEPT} Choose the folder again to save it.`,
  'save-full': `The disk is full. ${KEPT} Free some space, then save it again, or choose a folder on another disk.`,
  'save-gone': `The folder is no longer there. ${KEPT} Choose another folder to save it.`,
  save: `The file could not be written. ${KEPT} Save it again, or choose another folder.`,
  folder:
    'That folder could not be opened. Choose another one, such as a new folder inside Pictures.',
  read: 'The saved file could not be read back. It may have been moved, renamed or changed since. You can scan the frame again.',
  rewrite:
    'A saved file could not be updated. It may have been moved, renamed or changed since. Its scan was left as it was.',
  log: 'This is not a film log from the Dorkroom app. In the app, export the film log as JSON or a roll as CSV, then open that file here.',
  'number-taken': 'Another frame has that number already. Choose a free one.',
} satisfies Record<RollProblem, string>;

const frames = (count: number) =>
  `${count} ${count === 1 ? 'frame' : 'frames'}`;

/** What the last step did. */
export function describeNotice(notice: RollNotice): string {
  switch (notice.kind) {
    case 'saved':
      return `Frame ${notice.number} is saved as ${notice.fileName}.`;
    case 'downloaded':
      return `Frame ${notice.number} went to your downloads as ${notice.fileName}.`;
    case 'skipped':
      return `Frame ${notice.number} is skipped.`;
    case 'renumbered':
      if (!notice.fileName) return `This is now frame ${notice.number}.`;
      return notice.renamed
        ? `This is now frame ${notice.number}, in ${notice.fileName}.`
        : `This is now frame ${notice.number} in the list. The earlier file keeps its old name.`;
    case 'rewritten':
      return `The details are now in ${notice.count} saved ${notice.count === 1 ? 'file' : 'files'}.`;
    case 'log':
      return `The film log is open, with ${frames(notice.frames)}.`;
  }
}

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
