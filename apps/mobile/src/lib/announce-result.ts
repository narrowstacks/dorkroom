import {
  type BorderCalculation,
  calculateVolumes,
  type DilutionParsed,
  formatVolume,
  type HomeAnswer,
  type VolumeUnit,
} from '@dorkroom/logic';
import type { TimerStatus } from '@/lib/timer/types';
import { spokenDuration } from './spoken-time';

/**
 * What the screen reader says when a calculator's result changes. When it is
 * said is decided in `result-announcer.ts`. Each returns null while there is no
 * valid result.
 */

const plural = (n: string, unit: string) =>
  `${n} ${unit}${Number(n) === 1 ? '' : 's'}`;

/** "75mm" becomes "75 millimeters". */
export function speakFocalLength(formatted: string): string {
  return formatted.replace(/(\d+(?:\.\d+)?)mm\b/g, (_, n: string) =>
    plural(n, 'millimeter')
  );
}

const isFiniteNumber = (n: number) => Number.isFinite(n);

/** Exposure (stops): "New time 14.2 seconds". Null unless the time is finite. */
export function exposureAnnouncement(
  seconds: number,
  format: (seconds: number) => string
): string | null {
  if (!isFiniteNumber(seconds)) return null;
  return `New time ${spokenDuration(format(seconds))}`;
}

/** Resize: the hook's newTime is a one-decimal seconds string, or empty. */
export function resizeAnnouncement(newTimeSeconds: string): string | null {
  const seconds = Number.parseFloat(newTimeSeconds);
  if (!Number.isFinite(seconds)) return null;
  return `New time ${spokenDuration(`${seconds}s`)}`;
}

/** Reciprocity: "Adjusted exposure 2 minutes 5 seconds". Null unless finite. */
export function reciprocityAnnouncement(
  seconds: number,
  format: (seconds: number) => string
): string | null {
  if (!isFiniteNumber(seconds)) return null;
  return `Adjusted exposure ${spokenDuration(format(seconds))}`;
}

/** Lens: "Equivalent focal length 75 millimeters on Full frame". Null unless finite. */
export function lensAnnouncement(
  focalLength: number,
  format: (focalLength: number) => string,
  targetLabel: string
): string | null {
  if (!isFiniteNumber(focalLength)) return null;
  return `Equivalent focal length ${speakFocalLength(format(focalLength))} on ${targetLabel}`;
}

const FRACTION_WORDS = new Map<number, [string, string]>([
  [2, ['half', 'halves']],
  [4, ['quarter', 'quarters']],
  [8, ['eighth', 'eighths']],
  [16, ['sixteenth', 'sixteenths']],
]);
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five'];

function speakFraction(numerator: number, denominator: number): string {
  const words = FRACTION_WORDS.get(denominator);
  if (!words) return `${numerator} over ${denominator}`;
  const count = NUMBER_WORDS[numerator] ?? String(numerator);
  return `${count} ${numerator === 1 ? words[0] : words[1]}`;
}

// A whole number, a whole number and a fraction separated by whitespace, or a
// bare fraction. The separator is required, so `11/16"` is a fraction and not
// 1 and 1/16.
const MEASURE =
  /^(?:(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?|(\d+)\/(\d+))\s*("|cm)$/;

/**
 * Turns a displayed length into words VoiceOver reads cleanly: `8 3/4"`
 * becomes "8 and three quarters inches" (a bare 3/4 can be read as a date),
 * `17.8cm` becomes "17.8 centimeters". Text that is not a length is returned
 * unchanged.
 */
export function speakLength(formatted: string): string {
  if (formatted.startsWith('-'))
    return `minus ${speakLength(formatted.slice(1))}`;
  const match = MEASURE.exec(formatted.trim());
  if (!match) return formatted;
  const [, whole, mixedNumer, mixedDenom, bareNumer, bareDenom, unit] = match;
  const numer = mixedNumer ?? bareNumer;
  const denom = mixedDenom ?? bareDenom;
  const inches = unit === '"';
  if (numer !== undefined && denom !== undefined) {
    const fraction = speakFraction(Number(numer), Number(denom));
    if (whole === undefined) {
      return inches ? `${fraction} of an inch` : `${fraction} of a centimeter`;
    }
    return `${whole} and ${fraction} ${inches ? 'inches' : 'centimeters'}`;
  }
  const amount = whole ?? '0';
  const one = Number(amount) === 1;
  if (inches) return `${amount} ${one ? 'inch' : 'inches'}`;
  return `${amount} ${one ? 'centimeter' : 'centimeters'}`;
}

/** Mat: null while the layout is invalid, so the placeholder is never spoken. */
export function matAnnouncement(
  valid: boolean,
  formattedWidth: string,
  formattedHeight: string
): string | null {
  if (!valid) return null;
  return `Window opening ${speakLength(formattedWidth)} by ${speakLength(formattedHeight)}`;
}

type BorderResult = Pick<
  BorderCalculation,
  | 'printWidth'
  | 'printHeight'
  | 'leftBladeReading'
  | 'rightBladeReading'
  | 'topBladeReading'
  | 'bottomBladeReading'
>;

/**
 * Border: "Image 7 inches by 9 inches on 8 by 10 paper. Blades left 7.5 inches,
 * ...". The blade readings are what gets set on the easel, and the only part an
 * offset changes. `format` gives the displayed length (`7"`, `17.8cm`) and
 * `paperLabel` is the paper's trade size (`8×10`).
 */
export function borderAnnouncement(
  result: BorderResult,
  format: (inches: number) => string,
  paperLabel: string
): string | null {
  if (!(result.printWidth > 0 && result.printHeight > 0)) return null;
  const say = (inches: number) => speakLength(format(inches));
  return [
    `Image ${say(result.printWidth)} by ${say(result.printHeight)} on ${paperLabel.replace('×', ' by ')} paper`,
    `Blades left ${say(result.leftBladeReading)}, right ${say(result.rightBladeReading)}, top ${say(result.topBladeReading)}, bottom ${say(result.bottomBladeReading)}`,
  ].join('. ');
}

/**
 * Camera exposure: "Exposure value 12, f/8, 1/60, ISO 100". The settings are
 * part of the answer: a lighting preset solves one of them.
 */
export function cameraExposureAnnouncement(
  ev: number | string,
  settings: string
): string {
  return `Exposure value ${ev}, ${settings.replaceAll(' · ', ', ')}`;
}

/** Camera exposure, A against B: "2 stops difference, A is darker than B". */
export function comparisonAnnouncement(
  stopsDifference: number,
  description: string
): string | null {
  if (!Number.isFinite(stopsDifference)) return null;
  if (stopsDifference === 0) return description;
  return `${plural(String(Math.abs(stopsDifference)), 'stop')} difference, ${description}`;
}

const VOLUME_WORDS = new Map<VolumeUnit, string>([
  ['ml', 'milliliters'],
  ['floz', 'fluid ounces'],
]);

/** Volume mixer: "Developer 5.8 milliliters, water 284.2 milliliters". */
export function mixAnnouncement(
  totalMl: number,
  dilution: DilutionParsed | null,
  unit: VolumeUnit
): string | null {
  if (!dilution || !Number.isFinite(totalMl) || totalMl <= 0) return null;
  const { concentrate, water } = calculateVolumes(totalMl, dilution);
  const say = (ml: number) =>
    `${formatVolume(ml, unit, { includeUnit: false })} ${VOLUME_WORDS.get(unit) ?? unit}`;
  return `Developer ${say(concentrate)}, water ${say(water)}`;
}

/** Home search: the answer card's notice, title and figure. */
export function homeAnswerAnnouncement(
  answer: Pick<HomeAnswer, 'notice' | 'title' | 'figure'>
): string {
  const { notice, title, figure } = answer;
  const value = figure
    ? [figure.value, figure.unit].filter(Boolean).join(' ')
    : null;
  const answerText = [title, value, figure?.caption].filter(Boolean).join(', ');
  // A notice is one or more whole sentences.
  return notice ? `${notice} ${answerText}` : answerText;
}

interface TimerMoment {
  status: TimerStatus;
  /** Null when there are no stages. */
  stageName: string | null;
  /** Null when the stage has no agitation schedule. */
  agitating: boolean | null;
}

/**
 * Process timer: speaks the moments, never the countdown. Each phrase stays the
 * same for as long as its moment lasts, so the ticks between are silent.
 */
export function timerAnnouncement({
  status,
  stageName,
  agitating,
}: TimerMoment): string | null {
  if (status === 'completed') return 'Process complete';
  if (status !== 'running' || stageName === null) return null;
  if (agitating === null) return stageName;
  return `${stageName}, ${agitating ? 'agitate now' : 'no agitation now'}`;
}
