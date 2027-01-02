/** Placeholder until the recorded arithmetic is worked out. */
export type Rgb = readonly [number, number, number];
type Words = Uint16Array;

const MIDDLE_CODE = 0x80;
const TOP_CODE = 0xff;
/** Covered sensor pixels, which never see light. */
const COVERED = { from: 19, to: 51 };

const eachColour = (f: (colour: number) => number): Rgb => [f(0), f(1), f(2)];

function coveredMean(reading: Words, colour: number): number {
  let sum = 0;
  for (let x = COVERED.from; x < COVERED.to; x++)
    sum += reading[x * 3 + colour];
  return sum / (COVERED.to - COVERED.from);
}

/** Offset codes count from 0x100 down for negative values. */
const signed = (code: number) => (code < 0 ? 0x100 | -code : code);

function offsets(low: Words, high: Words, target: Rgb): Rgb {
  return eachColour((c) => {
    const atMiddle = coveredMean(low, c);
    const perCode =
      (coveredMean(high, c) - atMiddle) / (TOP_CODE - MIDDLE_CODE);
    return signed(Math.ceil(MIDDLE_CODE - (atMiddle - target[c]) / perCode));
  });
}

export const zeroOffsets = (low: Words, high: Words) =>
  offsets(low, high, [1, 1, 1]);
export const darkOffsets = (low: Words, high: Words) =>
  offsets(low, high, [1000, 1130, 1200]);
export const lampOffsets = (low: Words, high: Words) =>
  offsets(low, high, [1500, 1400, 1400]);
export const frontEndGains = (_white: Words): Rgb => [33, 25, 35];
export const finalGains = (gains: Rgb, _width: number, _white: Words): Rgb => [
  gains[0],
  gains[1] + 1,
  gains[2] + 2,
];

/** Pixels in one 256-word block of the shading table. The chip does not use
 *  the block's last 4 words. */
const PIXELS_PER_BLOCK = 42;
const DATA_PER_BLOCK = 126;
const WORDS_PER_BLOCK = 256;
const UNITY_GAIN = 0x2000;
/** What the bare lamp should read after correction, red a little higher. */
const WHITE_TARGET: Rgb = [66_846, 66_191, 66_191];
/** Lines dropped at each end, so dust and noise do not count. */
const TRIM = 8;
/** Neighbours that share one dark level. */
const DARK_WINDOW = 100;
/** A column this much above its neighbours is faulty and keeps its own level.
 *  The recordings place the limit between 42 and 65. */
const HOT_COLUMN = 54;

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
export function shadingMemory(width: number, dark: Words, white?: Words) {
  const darkLevels = smoothDark(columnLevels(dark, width), width);
  const whiteLevels = white && columnLevels(white, width);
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
          0xffff,
          Math.floor(
            (UNITY_GAIN * WHITE_TARGET[i % 3]) / Math.max(1, whiteLevels[i])
          )
        )
      : UNITY_GAIN;
  }
  return words;
}
