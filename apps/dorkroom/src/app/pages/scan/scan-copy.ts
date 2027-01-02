import type { ScanPhase } from '../../lib/scanner/types';
import type { ScanProblem } from './scan-session';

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
  { upTo: 1200, label: 'Web', use: 'Sharing online and small prints.' },
  { upTo: 1800, label: 'Small prints', use: 'Screens and postcard prints.' },
  { upTo: 2400, label: 'Medium prints', use: 'A good everyday size.' },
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

export const PHASE_LABELS = {
  starting: 'Waking the scanner',
  calibrating: 'Measuring the lamp',
  moving: 'Moving to the frame',
  scanning: 'Scanning',
  returning: 'Sending the carriage home',
} satisfies Record<ScanPhase, string>;

export const PROBLEM_MESSAGES = {
  'picker-closed':
    'No scanner was chosen. If yours was not in the list, check that it is switched on and plugged straight into the computer, then try again.',
  'access-denied':
    'Something else has hold of the scanner. Close SilverFast or any other scanning program, then connect again. On Windows, the scanner also needs the WinUSB driver, and on Linux a udev rule: see Before you connect.',
  disconnected:
    'The scanner was unplugged or switched off. Plug it back in, switch it on, wait for the light to settle, then connect again.',
  'no-answer':
    'The scanner did not answer. Switch it off and on, then connect again.',
  'unexpected-answer':
    'The scanner answered in a way this page does not know, so it stopped there. Switch the scanner off and on, then connect again.',
  calibration:
    'The scanner could not measure its lamp. Check that the film holder is clicked into place, then scan again.',
  failed:
    'Something went wrong. If it happens again, try a lower resolution or close other tabs to free memory.',
} satisfies Record<ScanProblem, string>;
