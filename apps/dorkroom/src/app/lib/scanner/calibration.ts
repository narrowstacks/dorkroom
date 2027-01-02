/**
 * How the OpticFilm 8200i is set up before each scan: the front end's offset
 * and gain codes, and the table that evens out the sensor's pixels.
 *
 * Worked out from public recordings
 * (https://github.com/jboneng/pyopticfilm_captures, GPL-3.0-or-later). Every
 * rule gives the recorded values exactly, which the tests check.
 */
import { ScannerFault } from './types';

export type Rgb = readonly [number, number, number];
type Words = Uint16Array;

const MIDDLE_CODE = 0x80;
const TOP_CODE = 0xff;
/** Codes between the two offset readings. */
const CODES_APART = TOP_CODE - MIDDLE_CODE;
/** Covered sensor pixels, which never see light. */
const COVERED = { from: 19, to: 51 };
const MAX_LEVEL = 0xffff;
const MAX_GAIN_CODE = 63;
/** Limits for a lamp that looks healthy. Its brightest spot reads 34,200 to
 *  43,300 in the recordings, and 16,600 to 18,900 in infrared. Half the light,
 *  less than the highest gain can lift, or full scale is a fault. */
const LAMP_TOO_DARK = 17_000;
const INFRARED_TOO_DARK = 10_100;
const LAMP_TOO_BRIGHT = 65_000;
/** Pixels averaged when looking for the brightest spot of the lamp. */
const PEAK_PIXELS = 4;

const eachColour = (f: (colour: number) => number): Rgb => [f(0), f(1), f(2)];

function coveredMean(reading: Words, colour: number): number {
  let sum = 0;
  for (let x = COVERED.from; x < COVERED.to; x++)
    sum += reading[x * 3 + colour];
  return Math.floor(sum / (COVERED.to - COVERED.from));
}

/** The front end takes an offset as a sign bit and a size. */
const withSign = (code: number) => {
  const limited = Math.max(-TOP_CODE, Math.min(TOP_CODE, code));
  return limited < 0 ? 0x100 | -limited : limited;
};

/**
 * Offset codes that bring black to zero and then lift it by whole codes worth
 * at most `lifts`, from readings at code 0x80 (`low`) and 0xff (`high`).
 */
function offsets(low: Words, high: Words, lifts: readonly Rgb[]): Rgb {
  return eachColour((c) => {
    const black = coveredMean(low, c);
    const range = coveredMean(high, c) - black;
    if (range <= 0) {
      throw new ScannerFault(
        'calibration',
        'The sensor did not react to its offset setting.'
      );
    }
    const zero = MIDDLE_CODE - Math.floor((black * CODES_APART) / range);
    const lift = lifts.reduce(
      (sum, levels) => sum + Math.floor((levels[c] * CODES_APART) / range),
      0
    );
    return withSign(zero + lift);
  });
}

const DARK_LIFT: Rgb = [1280, 1280, 1280];
const LAMP_LIFT: Rgb = [512, 256, 256];

/** Black at zero, for finding the gains. */
export const zeroOffsets = (low: Words, high: Words) => offsets(low, high, []);
/** Black well above zero, so the dark reading cuts nothing off. */
export const darkOffsets = (low: Words, high: Words) =>
  offsets(low, high, [DARK_LIFT]);
/** A little higher still, for the lamp reading and the picture. */
export const lampOffsets = (low: Words, high: Words) =>
  offsets(low, high, [DARK_LIFT, LAMP_LIFT]);

/** The same for the infrared lamp, which has no separate dark level. */
export const infraredOffsets = (low: Words, high: Words) =>
  offsets(low, high, [[2048, 2048, 2048]]);

/** Gain codes that bring the brightest spot of the lamp to full scale. The
 *  front end multiplies by 6 / (1 + 5 * (63 - code) / 63). */
export function frontEndGains(lamp: Words, infrared = false): Rgb {
  const darkest = infrared ? INFRARED_TOO_DARK : LAMP_TOO_DARK;
  const width = lamp.length / 3;
  return eachColour((c) => {
    let peak = 0;
    for (let x = 0; x < width; x += PEAK_PIXELS) {
      const end = Math.min(x + PEAK_PIXELS, width);
      let sum = 0;
      for (let i = x; i < end; i++) sum += lamp[i * 3 + c];
      peak = Math.max(peak, sum / (end - x));
    }
    if (peak < darkest || peak > LAMP_TOO_BRIGHT) {
      throw new ScannerFault(
        'calibration',
        `The lamp is too ${peak < darkest ? 'dark' : 'bright'} to scan.`
      );
    }
    return Math.floor(75.6 * (1 - peak / MAX_LEVEL));
  });
}

/** Green and blue get a little more gain for the picture itself. */
export const pictureGains = ([red, green, blue]: Rgb): Rgb => [
  red,
  Math.min(MAX_GAIN_CODE, green + 1),
  Math.min(MAX_GAIN_CODE, blue + 2),
];

/** Pixels in one 256-word block of the shading table. The chip does not use
 *  the block's last 4 words. */
const PIXELS_PER_BLOCK = 42;
const DATA_PER_BLOCK = 126;
const WORDS_PER_BLOCK = 256;
const UNITY_GAIN = 0x2000;
/** Gains are 1.03 to 1.61 in the recordings. More than this means that film,
 *  a holder or dirt covers the calibration spot. */
const HIGHEST_GAIN = 2.5;
/** Share of columns that may be dirty or clipped. */
const FAULTY_COLUMNS = 0.01;
/** What the bare lamp should read after correction, red a little higher. */
const WHITE_TARGET: Rgb = [66_846, 66_191, 66_191];
const INFRARED_TARGET: Rgb = [77_824, 77_824, 77_824];
/** Lines dropped at each end, so dust and noise do not count. */
const TRIM = 8;
/** Neighbours that share one dark level. */
const DARK_WINDOW = 100;
/** A column this much above its neighbours is faulty and keeps its own level.
 *  In the recordings 62 is still evened out and 65 is not. */
const HOT_COLUMN = 63;

/** Each column's mean over all lines, without the extremes. */
function columnLevels(reading: Words, width: number): Uint16Array {
  const samples = width * 3;
  const lines = reading.length / samples;
  const levels = new Uint16Array(samples);
  const column = new Uint16Array(lines);
  for (let i = 0; i < samples; i++) {
    for (let line = 0; line < lines; line++) {
      column[line] = reading[line * samples + i];
    }
    column.sort();
    let sum = 0;
    for (let line = TRIM; line < lines - TRIM; line++) sum += column[line];
    levels[i] = Math.floor(sum / (lines - 2 * TRIM));
  }
  return levels;
}

/** Refuses a lamp reading that would spoil the picture without a word. */
function checkWhite(levels: Uint16Array, target: Rgb): void {
  let covered = 0;
  let clipped = 0;
  for (const [i, level] of levels.entries()) {
    if (level * HIGHEST_GAIN < target[i % 3]) covered++;
    if (level === MAX_LEVEL) clipped++;
  }
  const limit = levels.length * FAULTY_COLUMNS;
  if (covered > limit || clipped > limit) {
    throw new ScannerFault(
      'calibration',
      covered > limit
        ? 'Something covers the light where the scanner measures it.'
        : 'The lamp is too bright to scan.'
    );
  }
}

function smoothDark(levels: Uint16Array, width: number): Uint16Array {
  const smooth = new Uint16Array(levels.length);
  for (let c = 0; c < 3; c++) {
    let sum = 0;
    for (let x = width - 1; x >= 0; x--) {
      const own = levels[x * 3 + c];
      sum += own;
      if (x + DARK_WINDOW < width) sum -= levels[(x + DARK_WINDOW) * 3 + c];
      const mean = Math.floor(sum / Math.min(DARK_WINDOW, width - x));
      smooth[x * 3 + c] = own - mean > HOT_COLUMN ? own : mean;
    }
  }
  return smooth;
}

/**
 * The table the chip corrects every pixel with: a dark level to subtract and
 * a gain to multiply by, for each colour of each pixel. Without `white` the
 * gain is 1 everywhere.
 */
export function shadingMemory(
  width: number,
  dark: Words,
  white?: Words,
  infrared = false
) {
  const target = infrared ? INFRARED_TARGET : WHITE_TARGET;
  const darkLevels = smoothDark(columnLevels(dark, width), width);
  const whiteLevels = white && columnLevels(white, width);
  if (whiteLevels) checkWhite(whiteLevels, target);
  const blocks = Math.floor(width / PIXELS_PER_BLOCK);
  const words = new Uint16Array(
    blocks * WORDS_PER_BLOCK + (width % PIXELS_PER_BLOCK) * 6
  );
  for (let i = 0; i < width * 3; i++) {
    const block = Math.floor(i / DATA_PER_BLOCK);
    const at = block * WORDS_PER_BLOCK + (i % DATA_PER_BLOCK) * 2;
    words[at] = darkLevels[i];
    words[at + 1] = whiteLevels
      ? Math.min(
          MAX_LEVEL,
          Math.floor((UNITY_GAIN * target[i % 3]) / Math.max(1, whiteLevels[i]))
        )
      : UNITY_GAIN;
  }
  return words;
}
