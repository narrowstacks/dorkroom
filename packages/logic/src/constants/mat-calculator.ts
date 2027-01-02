/**
 * Mat Cut Calculator
 *
 * Domain logic and constants for the single-window mat calculator. Inputs are
 * fraction-friendly strings (e.g. "3 1/2") because that is how matting work is
 * measured in the shop; helpers here parse and format those values.
 */

import { parseDecimalInput } from '../utils/input-validation';
import type { MeasurementUnit } from '../utils/unit-conversion';

export const MAT_CALCULATOR_STORAGE_KEY = 'matCalculatorState_v1';

export interface MatBorders {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface MatPreset {
  label: string;
  w: number;
  h: number;
}

/** Common pre-cut mat board / frame sizes (inches). */
export const MAT_PRESETS: readonly MatPreset[] = [
  { label: '8×10', w: 8, h: 10 },
  { label: '11×14', w: 11, h: 14 },
  { label: '16×20', w: 16, h: 20 },
  { label: '18×24', w: 18, h: 24 },
  { label: '20×24', w: 20, h: 24 },
  { label: '24×30', w: 24, h: 30 },
];

/** Default form values (strings so fraction entry round-trips through state). */
export const MAT_CALCULATOR_DEFAULTS = {
  outerW: '16',
  outerH: '20',
  borderTop: '3',
  borderBottom: '3 1/2',
  borderLeft: '2 3/4',
  borderRight: '2 3/4',
  artW: '11',
  artH: '14',
  reveal: '1/4',
  bottomWeight: false,
};

export type MatCalculatorState = typeof MAT_CALCULATOR_DEFAULTS;

const VULGAR_FRACTIONS = new Map([
  ['½', 1 / 2],
  ['⅓', 1 / 3],
  ['⅔', 2 / 3],
  ['¼', 1 / 4],
  ['¾', 3 / 4],
  ['⅕', 1 / 5],
  ['⅖', 2 / 5],
  ['⅗', 3 / 5],
  ['⅘', 4 / 5],
  ['⅙', 1 / 6],
  ['⅚', 5 / 6],
  ['⅛', 1 / 8],
  ['⅜', 3 / 8],
  ['⅝', 5 / 8],
  ['⅞', 7 / 8],
]);

const GLYPH_RE = new RegExp(
  `^(\\d+)?\\s*([${[...VULGAR_FRACTIONS.keys()].join('')}])$`
);

/** Trailing marks that mean inches: `"`, `″`, iOS smart quotes, `′′`, `''`, `in`. */
export const INCH_MARKS = ['"', '″', '“', '”', '′′', "''", 'in'];

/**
 * Trim `str` and drop one trailing unit mark from `marks` (case-insensitive),
 * plus any space before it. Done without a `\s*...$` regex, which backtracks
 * polynomially on long runs of spaces.
 */
export function stripMatSuffix(str: string, marks: readonly string[]): string {
  const s = str.trim();
  const lower = s.toLowerCase();
  const mark = marks.find((m) => lower.endsWith(m));
  return mark ? s.slice(0, -mark.length).trimEnd() : s;
}

/**
 * Parse a measurement string into inches. Accepts decimals ("1.5", or "1,5"
 * with a comma separator), simple fractions ("1/4"), mixed numbers ("1 1/2",
 * "1-1/2" or "1–1/2") and fraction glyphs ("3½", "3 ½"), each with an optional
 * trailing inch mark (`"`, `″`, iOS smart quotes `”`/`“`, `′′`, `''` or
 * `in`). Returns NaN for empty input, a zero
 * denominator, a negative number, or any text left over, so a typo never reads as a truncated
 * number.
 */
export function parseMatInput(str: string | number): number {
  const s = stripMatSuffix(String(str), INCH_MARKS);
  if (s === '') return NaN;
  const glyph = s.match(GLYPH_RE);
  if (glyph)
    return Number(glyph[1] ?? 0) + (VULGAR_FRACTIONS.get(glyph[2]) ?? NaN);
  const ratio = (numer: string, denom: string) =>
    Number(denom) === 0 ? NaN : Number(numer) / Number(denom);
  const mixed = s.match(/^(\d+(?:\.\d+)?)(?:\s+|\s*[-–]\s*)(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + ratio(mixed[2], mixed[3]);
  const fraction = s.match(/^(\d+)\/(\d+)$/);
  if (fraction) return ratio(fraction[1], fraction[2]);
  // No measurement on a mat is negative, and the fractions above refuse a minus.
  const decimal = parseDecimalInput(s);
  return decimal < 0 ? NaN : decimal;
}

/**
 * Render a decimal as a fraction string rounded to the nearest 1/`denom`,
 * with a trailing inch mark (e.g. 3.5 → `3 1/2"`).
 */
export function toFraction(decimal: number, denom = 16): string {
  if (isNaN(decimal) || decimal < 0) return '';
  const whole = Math.floor(decimal + 1e-9);
  const frac = decimal - whole;
  let numer = Math.round(frac * denom);
  let d = denom;
  if (numer >= d) return `${whole + 1}"`;
  if (numer === 0) return `${whole}"`;
  while (numer % 2 === 0 && d % 2 === 0) {
    numer /= 2;
    d /= 2;
  }
  return whole === 0 ? `${numer}/${d}"` : `${whole} ${numer}/${d}"`;
}

/** Same as toFraction but without the trailing inch mark, for input fields. */
export function toFractionInput(decimal: number, denom = 16): string {
  return toFraction(decimal, denom).replace(/"$/, '');
}

/**
 * Build a formatter that renders a measurement, falling back to a placeholder
 * while the inputs are invalid. `format` defaults to the nearest-1/16 fraction
 * with an inch mark; pass one in to render the value in another unit (the web
 * app supplies a centimetre formatter for metric users). The value handed to
 * `format` is always in inches.
 */
export function makeMatFormatter(
  valid: boolean,
  format: (inches: number) => string = toFraction
) {
  return (v: number): string => {
    if (!valid || isNaN(v)) return '· · ·';
    return format(v);
  };
}

/**
 * Format a value that can go negative, such as reveal-mode overlap: positive
 * means the mat covers the art by that much, negative means the window is
 * larger than the art and leaves a gap instead. `fmt` (from `makeMatFormatter`,
 * imperial `toFraction` or the web app's metric formatter) returns an empty
 * string for negative input because that is the right behavior for a
 * measurement field — a border or window can never legitimately be negative.
 * Overlap can, so this formats the magnitude through `fmt` and prefixes a
 * minus sign, keeping that contract intact everywhere else. See #342.
 */
export function formatSignedMatValue(
  fmt: (inches: number) => string,
  value: number
): string {
  const formatted = fmt(Math.abs(value));
  return value < 0 && formatted !== '' && formatted !== '· · ·'
    ? `-${formatted}`
    : formatted;
}

/** The mat geometry a set of form values describes, in inches. */
export interface MatLayout {
  /** Outer mat width and height. */
  ow: number;
  oh: number;
  /** Borders: top, bottom, left, right. */
  bt: number;
  bb: number;
  bl: number;
  br: number;
  /** Artwork width and height (NaN when not given). */
  aw: number;
  ah: number;
  /** Reveal, 0 when not given. */
  revVal: number;
  /** False when a reveal was typed but does not parse. */
  revealValid: boolean;
  /** Window (sight opening) width and height. */
  windowW: number;
  windowH: number;
  /** Whether the outer mat has a positive size on both axes. */
  outerValid: boolean;
  /** Whether the outer mat and borders leave a positive window on both axes. */
  valid: boolean;
  /** Whether the artwork size is given and positive (reveal mode). */
  artValid: boolean;
  /** Mat coverage onto the artwork per side; NaN without artwork. */
  overlapLeft: number;
  overlapTop: number;
}

/**
 * Parse the mat form's fraction-friendly strings and derive the window and
 * reveal geometry. The mat hook and the shared-link preview card both read
 * their numbers from here.
 *
 * @example
 * ```typescript
 * const layout = calculateMatLayout(MAT_CALCULATOR_DEFAULTS);
 * // layout.windowW === 10.5, layout.windowH === 13.5
 * ```
 */
export function calculateMatLayout(values: MatCalculatorState): MatLayout {
  const ow = parseMatInput(values.outerW);
  const oh = parseMatInput(values.outerH);
  const bt = parseMatInput(values.borderTop);
  const bb = parseMatInput(values.borderBottom);
  const bl = parseMatInput(values.borderLeft);
  const br = parseMatInput(values.borderRight);
  const aw = parseMatInput(values.artW);
  const ah = parseMatInput(values.artH);
  const rev = parseMatInput(values.reveal);
  // An empty reveal means none; a typed one that does not parse is invalid,
  // not 0, so a typo never yields a window sized for no reveal.
  const revealValid = String(values.reveal).trim() === '' || !isNaN(rev);
  const revVal = isNaN(rev) ? 0 : rev;

  const bordersValid =
    !isNaN(bt) &&
    !isNaN(bb) &&
    !isNaN(bl) &&
    !isNaN(br) &&
    bt >= 0 &&
    bb >= 0 &&
    bl >= 0 &&
    br >= 0;
  const outerValid = !isNaN(ow) && !isNaN(oh) && ow > 0 && oh > 0;
  const windowW = ow - bl - br;
  const windowH = oh - bt - bb;
  const valid =
    outerValid && bordersValid && revealValid && windowW > 0 && windowH > 0;
  const artValid = !isNaN(aw) && !isNaN(ah) && aw > 0 && ah > 0;

  return {
    ow,
    oh,
    bt,
    bb,
    bl,
    br,
    aw,
    ah,
    revVal,
    revealValid,
    windowW,
    windowH,
    outerValid,
    valid,
    artValid,
    overlapLeft: artValid ? (aw - windowW) / 2 : NaN,
    overlapTop: artValid ? (ah - windowH) / 2 : NaN,
  };
}

/** Extra bottom border (optical centering) scaled to the total vertical border. */
export function bottomWeightFor(vTotal: number): number {
  if (vTotal > 12) return 1;
  if (vTotal > 8) return 0.75;
  if (vTotal > 4) return 0.5;
  return 0.25;
}

const MM_PER_INCH = 25.4;

/** Imperial best-fit denominator: borders land on the 1/16" grid, the one every display and cutter scale speaks. */
export const MAT_BEST_FIT_DENOM = 16;

/**
 * Grid, in inches, that "Best fit borders" snaps to: 1/16" imperial and 1mm
 * metric.
 */
export function matSnapStep(unit: MeasurementUnit = 'imperial'): number {
  return unit === 'metric' ? 1 / MM_PER_INCH : 1 / MAT_BEST_FIT_DENOM;
}

/**
 * How far the window may sit from the reveal target before the page warns.
 * Best fit snaps the total border to its grid, so it can leave up to half a
 * step. The tolerance is one unit-independent constant (the larger half-step
 * across units, plus float noise), so a best fit made in metric does not warn
 * after switching to imperial or vice versa. Hand-entered mismatches below it
 * (about 1/32") are not flagged; that is below mat-cutter precision.
 */
export function matRevealTolerance(): number {
  return Math.max(matSnapStep('imperial'), matSnapStep('metric')) / 2 + 1e-3;
}

/**
 * Render best-fit borders (inches, already on the snap grid) as the string
 * written into a form field. Imperial gives a 1/16 fraction; metric gives
 * decimal inches precise enough that the centimetre field shows exact mm.
 */
export function matBorderToInput(
  inches: number,
  unit: MeasurementUnit = 'imperial'
): string {
  if (unit === 'metric') return String(Number(inches.toFixed(5)));
  return toFractionInput(inches, MAT_BEST_FIT_DENOM);
}

/**
 * Compute borders that center the artwork in the outer mat, optionally
 * bottom-weighting the vertical split for optical center. `rev` is the reveal
 * (how far the mat overlaps the art per side). Returns null when the artwork
 * plus reveal cannot fit inside the outer mat.
 *
 * With `snapStep` (inches) every border lands on that grid while the totals
 * left+right and top+bottom stay as close to exact as the grid allows (exact
 * whenever the total is itself on the grid). Each pair is split by flooring
 * left/top and giving the remainder to right/bottom, so the two sides never
 * round the same way and drift the window. Rounding each border independently
 * is what made #341's best fit trip the reveal-mismatch warning.
 */
export function bestFitBorders(
  ow: number,
  oh: number,
  aw: number,
  ah: number,
  rev: number,
  bottomWeight: boolean,
  snapStep?: number
): MatBorders | null {
  const winW = aw - 2 * rev;
  const winH = ah - 2 * rev;
  const hTotal = ow - winW;
  const vTotal = oh - winH;
  if (winW <= 0 || winH <= 0 || hTotal <= 0 || vTotal <= 0) return null;
  const weight = bottomWeight ? Math.min(bottomWeightFor(vTotal), vTotal) : 0;
  if (!snapStep) {
    return {
      top: (vTotal - weight) / 2,
      bottom: (vTotal + weight) / 2,
      left: hTotal / 2,
      right: hTotal / 2,
    };
  }
  const EPS = 1e-6;
  const hUnits = Math.round(hTotal / snapStep);
  const vUnits = Math.round(vTotal / snapStep);
  const weightUnits = weight / snapStep;
  const leftUnits = Math.floor(hUnits / 2 + EPS);
  const topUnits = Math.min(
    vUnits,
    Math.max(0, Math.floor((vUnits - weightUnits) / 2 + EPS))
  );
  return {
    top: topUnits * snapStep,
    bottom: (vUnits - topUnits) * snapStep,
    left: leftUnits * snapStep,
    right: (hUnits - leftUnits) * snapStep,
  };
}
