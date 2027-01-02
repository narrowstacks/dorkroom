/* eslint-disable react-doctor/server-sequential-independent-await -- the steps share one thread, so together they are no faster */
import { nextTask } from '../scan/scan-pixels';
import type { ScanImage } from './types';

export interface DustRemovalOptions {
  signal?: AbortSignal;
  /** Share of the work done, 0..1. */
  onProgress?: (fraction: number) => void;
}

/** Pixels, to a hundredth. */
export interface Shift {
  x: number;
  y: number;
}

export interface DustRemovalResult {
  /** The repaired picture. The input itself when nothing was changed. */
  image: ScanImage;
  /** Share of pixels changed, 0..1. */
  repaired: number;
  /** Where the infrared picture sits: the spot at (x, y) in colour is at
   *  (x + shift.x, y + shift.y) in infrared. */
  shift: Shift;
  /** The film itself blocks infrared (silver black-and-white, Kodachrome), so
   *  the picture was left alone. */
  skipped: boolean;
  /** So much looks like dust that repairs would hide the picture, so it was
   *  left alone. */
  tooDusty: boolean;
  /** There is dust, but the two passes could not be lined up, so the picture
   *  was left alone. `shift` is then 0. */
  misaligned: boolean;
}

// Sizes on film, in millimetres.
const SHIFT_WINDOW = 0.09;
/** Least height of the best match over the others, in their own standard
 *  deviations. Passes that line up gave 4.3 and more, others 3 at most. */
const CLEAR_MATCH = 3.7;
/** Enough where red dims at least as much as infrared, as under dust. A long
 *  hair or the strokes of letters fit almost as well a little way along. */
const STRONG_MATCH = 3;
const BACKGROUND_CELL = 0.45;
/** Dark areas at least this long both ways are the holder, not dust. */
const HOLDER_SIZE = 0.6;
const HOLDER_MARGIN = 0.25;
/** A shadow along the frame's edge at least this long is the holder. Hairs that
 *  hang over the edge cross it in far less. */
const HOLDER_EDGE = 0.3;
/** Specks are wider than this, so averaging over it only drops noise. */
const SPECK_RADIUS = 0.013;
const MASK_MARGIN = 0.022;
/** How far around a spot the two passes may disagree. */
const MISFIT_REACH = 0.045;
const KERNEL_RADIUS = 0.045;
const RAY_LENGTH = 0.6;
const GRAIN_REACH = 0.3;

/** Infrared under this share of the film's own level may be the holder. */
const HOLDER_LEVEL = 0.45;
/** At the edge of the frame only the holder's soft shadow may show. These are
 *  shares of the film's own level: one that proves it, and where it ends. */
const SHADOW_LEVEL = 0.85;
const SHADOW_END = 0.94;
/** Every colour over this is the bare lamp, seen through a sprocket hole. */
const BARE_LIGHT = 0.9 * 65_535;

// Infrared dips below the background, in natural-log units.
const MIN_SEED_DIP = 0.02;
const MIN_EDGE_DIP = 0.008;
const SEED_SIGMAS = 5.5;
/** Fainter spots count too, but only on plain film: see {@link MAX_PLAIN}. */
const FAINT_SIGMAS = 4;
const MIN_FAINT_DIP = 0.023;
const EDGE_SIGMAS = 2.5;
const MIN_SIGMA = 0.002;
/** An infrared dip this deep is dust without asking the picture. */
const PLAIN_DIP = 0.1;
/** Log red between the thinnest and the densest film. An infrared dip that so
 *  much leak could make is never plain. */
const FILM_RANGE = 2.5;
/** Least match between a shallow dip and the picture, as Student's t. */
const MIN_MATCH = 3;
/** Least evidence of both together: depth in sigmas and match, as the root of
 *  their squares. In 252 simulated clean frames with the noise of a real scan
 *  chance never got this far. */
const MIN_EVIDENCE = 7;
/** Colour dips 2 to 5 times as deep as infrared. Past this, a shallow infrared
 *  dip only happens to lie on an edge of the picture. */
const MAX_GAIN = 10;
const MAX_FAINT_GAIN = 6;
/** The grain of silver film dims both passes alike, and dust does not. */
const MIN_FAINT_GAIN = 2;
/** Film is plain where its log light varies less than this, grain included. */
const MAX_PLAIN = 0.05;

/** More of the frame than this is not dust, before and after the margin. A
 *  very dusty negative measured 7% before it. */
const MAX_DEFECT = 0.12;
const MAX_COVERED = 0.25;
/** Infrared density per red density. C-41 dyes gave 0.035; silver gives ~1. */
const MAX_LEAK = 0.12;
/** Least share of the film in a tone that has a say in how steep the leak is. */
const LEAK_SHARE = 0.02;
/** The leak may be this much steeper between two tones than on the whole.
 *  Dust darkens infrared about ten times as steeply as dyes do. */
const LEAK_BEND = 1.5;
const MIN_LEAK_LIMIT = 0.05;
/** Taken where a frame is too even to measure its leak. */
const LEAST_LEAK = 0.03;

/** Blocks the leak is measured on, in millimetres. */
const LEAK_BLOCK = 0.12;
const LEAK_BINS = 64;
/** Widest span of log red the leak table covers. */
const LEAK_SPAN = 11.1;

type Plane = Float32Array<ArrayBuffer>;
type Mask = Uint8Array<ArrayBuffer>;
/** The part of the whole job a step covers, as shares from and to. */
type Span = readonly [number, number];

/** Runs work row by row, letting the page breathe every few hundredths of a
 *  second. */
class Slicer {
  private since = performance.now();
  /** Some steps cover their span twice; the reported share only grows. */
  private reached = 0;

  constructor(private readonly options: DustRemovalOptions) {}

  async pause(fraction: number): Promise<void> {
    if (performance.now() - this.since < 30) return;
    this.reached = Math.max(this.reached, fraction);
    this.options.onProgress?.(this.reached);
    await nextTask();
    this.options.signal?.throwIfAborted();
    this.since = performance.now();
  }

  async rows(
    count: number,
    [from, to]: Span,
    row: (y: number) => void
  ): Promise<void> {
    for (let y = 0; y < count; y++) {
      row(y);
      if ((y & 7) === 7) await this.pause(from + ((to - from) * y) / count);
    }
  }
}

let logs: Plane | null = null;

/** Natural log of every 16-bit sample. */
function logTable(): Plane {
  if (!logs) {
    logs = new Float32Array(65_536);
    for (let v = 1; v < 65_536; v++) logs[v] = Math.log(v);
  }
  return logs;
}

const clamp = (v: number, low: number, high: number) =>
  v < low ? low : v > high ? high : v;

function quantile(sorted: Float32Array, share: number): number {
  return sorted[Math.floor(share * (sorted.length - 1))];
}

/** Mean over a square of side 2r+1, with edges repeated. */
async function boxBlur(
  plane: Plane,
  width: number,
  height: number,
  r: number,
  slicer: Slicer,
  span: Span
): Promise<Plane> {
  const out = new Float32Array(plane.length);
  const scale = 1 / (2 * r + 1) ** 2;
  // Row sums, only as many as the square is tall, to save memory.
  const held = 2 * r + 2;
  const ring = new Float32Array(held * width);
  const sumRow = (y: number) => {
    const row = y * width;
    const last = row + width - 1;
    const to = (y % held) * width - row;
    let sum = plane[row] * (r + 1);
    for (let k = 1; k <= r; k++) sum += plane[Math.min(last, row + k)];
    for (let i = row; i <= last; i++) {
      ring[to + i] = sum;
      sum += plane[Math.min(last, i + r + 1)] - plane[Math.max(row, i - r)];
    }
  };
  for (let y = 0; y <= Math.min(r, height - 1); y++) sumRow(y);
  const sums = new Float64Array(width);
  for (let k = -r; k <= r; k++) {
    const row = (clamp(k, 0, height - 1) % held) * width;
    for (let x = 0; x < width; x++) sums[x] += ring[row + x];
  }
  await slicer.rows(height, span, (y) => {
    if (y + r + 1 < height) sumRow(y + r + 1);
    const row = y * width;
    const add = (Math.min(height - 1, y + r + 1) % held) * width;
    const drop = (Math.max(0, y - r) % held) * width;
    for (let x = 0; x < width; x++) {
      out[row + x] = sums[x] * scale;
      sums[x] += ring[add + x] - ring[drop + x];
    }
  });
  return out;
}

/** Spreads a mask by `r` pixels in a square. */
async function grow(
  mask: Mask,
  width: number,
  height: number,
  r: number,
  slicer: Slicer,
  span: Span
): Promise<Mask> {
  const across = new Uint8Array(mask.length);
  const out = new Uint8Array(mask.length);
  await slicer.rows(height, span, (y) => {
    const row = y * width;
    let until = -1;
    for (let x = 0; x < Math.min(r, width); x++) if (mask[row + x]) until = x;
    until = until < 0 ? -1 : until + r;
    for (let x = 0; x < width; x++) {
      if (x + r < width && mask[row + x + r]) until = x + 2 * r;
      if (x <= until) across[row + x] = 1;
    }
  });
  const until = new Int32Array(width).fill(-1);
  for (let y = 0; y < Math.min(r, height); y++) {
    for (let x = 0; x < width; x++) {
      if (across[y * width + x]) until[x] = y + r;
    }
  }
  await slicer.rows(height, span, (y) => {
    const row = y * width;
    const ahead = y + r < height ? row + r * width : -1;
    for (let x = 0; x < width; x++) {
      if (ahead >= 0 && across[ahead + x]) until[x] = y + 2 * r;
      if (y <= until[x]) out[row + x] = 1;
    }
  });
  return out;
}

/**
 * Keeps the marked pixels that sit in a run of at least `size` both across
 * and down. A run that reaches the edge of the frame counts as long, so a thin
 * strip of holder stays and a hair hanging over the edge does not.
 */
async function keepLarge(
  mask: Mask,
  width: number,
  height: number,
  size: number,
  slicer: Slicer,
  span: Span
): Promise<Mask> {
  const across = new Uint8Array(mask.length);
  const out = new Uint8Array(mask.length);
  await slicer.rows(height, span, (y) => {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (!mask[row + x]) continue;
      const start = x;
      while (x < width && mask[row + x]) x++;
      if (x - start >= size || start === 0 || x === width) {
        across.fill(1, row + start, row + x);
      }
    }
  });
  const starts = new Int32Array(width).fill(-1);
  await slicer.rows(height + 1, span, (y) => {
    for (let x = 0; x < width; x++) {
      const on = y < height && mask[y * width + x];
      if (on) {
        if (starts[x] < 0) starts[x] = y;
      } else if (starts[x] >= 0) {
        if (y - starts[x] >= size || starts[x] === 0 || y === height) {
          for (let k = starts[x]; k < y; k++) {
            const i = k * width + x;
            out[i] = across[i];
          }
        }
        starts[x] = -1;
      }
    }
  });
  return out;
}

/**
 * Marks the holder where only its rim shows along a side of the frame, too
 * narrow for {@link keepLarge}: dark line by line, from the edge inwards.
 */
function markRim(
  light: Plane,
  mask: Mask,
  width: number,
  height: number,
  film: number,
  shortest: number,
  deepest: number
): void {
  const proof = film + Math.log(SHADOW_LEVEL);
  const end = film + Math.log(SHADOW_END);
  /** Walks one side. `at` gives the pixel `depth` in from its `k`th. */
  const walk = (
    length: number,
    depths: number,
    at: (k: number, depth: number) => number
  ) => {
    for (let k = 0; k < length; k++) {
      const start = k;
      let dark = 0;
      for (; k < length && light[at(k, 0)] < end; k++) {
        if (light[at(k, 0)] < proof) dark++;
      }
      if (dark < shortest) continue;
      for (let j = start; j < k; j++) {
        for (let depth = 0; depth < depths; depth++) {
          const i = at(j, depth);
          if (light[i] >= end) break;
          mask[i] = 1;
        }
      }
    }
  };
  const across = Math.min(deepest, width);
  const down = Math.min(deepest, height);
  const last = width * (height - 1);
  walk(height, across, (y, depth) => y * width + depth);
  walk(height, across, (y, depth) => (y + 1) * width - 1 - depth);
  walk(width, down, (x, depth) => depth * width + x);
  walk(width, down, (x, depth) => last - depth * width + x);
}

/** Where a parabola through three even samples peaks, from the middle one. */
function peakOffset(before: number, at: number, after: number): number {
  const bend = before - 2 * at + after;
  return bend < 0 ? clamp((before - after) / (2 * bend), -0.5, 0.5) : 0;
}

/**
 * How far the infrared picture is off. Dust darkens both passes, so the
 * darkest small spots of infrared are matched against detail in red. Null when
 * no place within `reach` clearly fits best.
 */
async function findShift(
  infrared: Plane,
  red: Plane,
  outside: Mask,
  width: number,
  height: number,
  reach: number,
  slicer: Slicer,
  [from, to]: Span
): Promise<Shift | null> {
  const spots: number[] = [];
  const edge = reach + 1;
  // Strong spots first; take about 20,000 from all over the frame.
  const counts = new Uint32Array(256);
  const level = (v: number) => clamp(Math.floor(-v * 500), 0, 255);
  const counted: Span = [from, (2 * from + to) / 3];
  const picked: Span = [counted[1], (from + 2 * to) / 3];
  await slicer.rows(height - 2 * edge, counted, (row) => {
    const start = (row + edge) * width;
    for (let i = start + edge; i < start + width - edge; i++) {
      if (!outside[i]) counts[level(infrared[i])]++;
    }
  });
  let least = 255;
  let total = counts[255];
  while (least > 10 && total + counts[least - 1] < 60_000) {
    least--;
    total += counts[least];
  }
  const stride = Math.max(1, Math.ceil(total / 30_000));
  let seen = 0;
  await slicer.rows(height - 2 * edge, picked, (row) => {
    const start = (row + edge) * width;
    for (let i = start + edge; i < start + width - edge; i++) {
      if (outside[i] || level(infrared[i]) < least) continue;
      if (seen++ % stride === 0) spots.push(i);
    }
  });
  if (spots.length < 20) return null;

  const side = 2 * edge + 1;
  const scores = new Float64Array(side * side);
  for (let dy = -edge; dy <= edge; dy++) {
    await slicer.pause(picked[1]);
    for (let dx = -edge; dx <= edge; dx++) {
      let sum = 0;
      const by = -dy * width - dx;
      for (const i of spots) {
        // Limits keep one black hair from outvoting everything else.
        sum += clamp(-infrared[i], 0, 0.2) * clamp(-red[i + by], -0.3, 0.3);
      }
      scores[(dy + edge) * side + dx + edge] = sum;
    }
  }
  let best = edge * side + edge;
  for (let dy = 1; dy < side - 1; dy++) {
    for (let dx = 1; dx < side - 1; dx++) {
      if (scores[dy * side + dx] > scores[best]) best = dy * side + dx;
    }
  }
  const at = scores[best];
  if (at <= 0) return null;
  let others = 0;
  let sum = 0;
  let square = 0;
  for (let k = 0; k < scores.length; k++) {
    const dx = (k % side) - (best % side);
    const dy = Math.floor(k / side) - Math.floor(best / side);
    if (Math.max(Math.abs(dx), Math.abs(dy)) <= 1) {
      // Still rising past the last place looked at.
      if (scores[k] > at) return null;
    } else if (Math.hypot(dx, dy) > edge / 2) {
      others++;
      sum += scores[k];
      square += scores[k] ** 2;
    }
  }
  const mean = sum / others;
  const deviation = Math.sqrt(square / others - mean ** 2);
  let own = 0;
  for (const i of spots) own += clamp(-infrared[i], 0, 0.2) ** 2;
  const needed = at > own ? STRONG_MATCH : CLEAR_MATCH;
  if (at - mean < needed * deviation) return null;
  const round = (v: number) => Math.round(v * 100) / 100 || 0;
  return {
    x: round(
      (best % side) - edge + peakOffset(scores[best - 1], at, scores[best + 1])
    ),
    y: round(
      Math.floor(best / side) -
        edge +
        peakOffset(scores[best - side], at, scores[best + side])
    ),
  };
}

/** Infrared that leaks through the dyes, as a function of log red. */
interface Leak {
  /** Infrared log level for each bin of log red. */
  table: Plane;
  /** Infrared density per red density over the range of the picture. */
  slope: number;
}

/**
 * Fits the leak on medians of small blocks. Dust darkens red and infrared
 * alike, so on single pixels it would pass for leakage.
 */
async function fitLeak(
  infrared: Plane,
  red: Plane,
  outside: Mask,
  width: number,
  height: number,
  block: number,
  uneven: Grid | null,
  slicer: Slicer,
  span: Span
): Promise<Leak> {
  const bins: number[][] = Array.from({ length: LEAK_BINS }, () => []);
  const step = Math.max(1, Math.floor(block / 5));
  const side = Math.ceil(block / step);
  const reds = new Float32Array(side * side);
  const lights = new Float32Array(side * side);
  let count = 0;
  await slicer.rows(Math.floor(height / block), span, (row) => {
    for (let left = 0; left + block <= width; left += block) {
      let n = 0;
      for (let y = row * block; y < (row + 1) * block; y += step) {
        for (let x = left; x < left + block; x += step) {
          const i = y * width + x;
          if (outside[i]) continue;
          reds[n] = red[i];
          lights[n++] = infrared[i];
        }
      }
      if (n < reds.length) continue;
      const level = quantile(reds.sort(), 0.5);
      const offset = uneven
        ? readGrid(uneven, uneven.level, left + block / 2, (row + 0.5) * block)
        : 0;
      const bin = Math.floor((level / LEAK_SPAN) * LEAK_BINS);
      bins[clamp(bin, 0, LEAK_BINS - 1)].push(
        quantile(lights.sort(), 0.5) - offset
      );
      count++;
    }
  });
  const table = new Float32Array(LEAK_BINS).fill(Number.NaN);
  const enough = Math.max(6, count / 2000);
  let fullest = 0;
  let weight = 0;
  let sumX = 0;
  let sumY = 0;
  let xx = 0;
  let xy = 0;
  for (const [x, values] of bins.entries()) {
    const n = values.length;
    if (n < enough) continue;
    table[x] = quantile(Float32Array.from(values).sort(), 0.5);
    if (n > bins[fullest].length) fullest = x;
    if (n < count * LEAK_SHARE) continue;
    weight += n;
    sumX += x * n;
    sumY += table[x] * n;
    xx += x * x * n;
    xy += x * table[x] * n;
  }
  if (Number.isNaN(table[fullest])) return { table: table.fill(0), slope: 0 };
  xx -= sumX ** 2 / (weight || 1);
  xy -= (sumX * sumY) / (weight || 1);
  const rise = xx > 0.5 ? xy / xx : 0;
  const perBin = LEAK_SPAN / LEAK_BINS;
  // Large dust fills whole blocks, and may be all there is of the densest
  // tones. Walking out from the commonest tone no faster than dyes can go
  // keeps it from passing for leakage. Tones with too little film carry on.
  const onward = clamp(rise, 0, MAX_LEAK * perBin);
  const limit = Math.max(MIN_LEAK_LIMIT * perBin, onward * LEAK_BEND);
  for (const way of [1, -1]) {
    let known = fullest;
    for (let k = fullest + way; k >= 0 && k < LEAK_BINS; k += way) {
      const gap = Math.abs(k - known);
      if (Number.isNaN(table[k])) continue;
      table[k] =
        table[known] +
        clamp(table[k] - table[known], -limit * gap, limit * gap);
      for (let j = known + way; j !== k; j += way) {
        const share = Math.abs(j - known) / gap;
        table[j] = table[known] + (table[k] - table[known]) * share;
      }
      known = k;
    }
    for (let k = known + way; k >= 0 && k < LEAK_BINS; k += way) {
      table[k] = table[k - way] + way * onward;
    }
  }
  return { table, slope: rise / perBin };
}

function leakAt(table: Plane, red: number): number {
  const at = clamp((red / LEAK_SPAN) * LEAK_BINS - 0.5, 0, LEAK_BINS - 1.001);
  const k = Math.floor(at);
  return table[k] + (table[k + 1] - table[k]) * (at - k);
}

/** Median and noise of infrared on a coarse grid, read back smoothly. */
interface Grid {
  columns: number;
  rows: number;
  cell: number;
  level: Plane;
  sigma: Plane;
}

async function measureGrid(
  plane: Plane,
  outside: Mask,
  width: number,
  height: number,
  cell: number,
  slicer: Slicer,
  span: Span
): Promise<Grid> {
  const columns = Math.max(1, Math.round(width / cell));
  const rows = Math.max(1, Math.round(height / cell));
  const level = new Float32Array(columns * rows).fill(Number.NaN);
  const sigma = new Float32Array(columns * rows);
  const step = Math.max(1, Math.floor(cell / 14));
  const half = cell * 0.75;
  const sample = new Float32Array((Math.ceil((2 * half) / step) + 2) ** 2);
  for (let row = 0; row < rows; row++) {
    await slicer.pause(span[0] + ((span[1] - span[0]) * row) / rows);
    for (let column = 0; column < columns; column++) {
      const cx = (column + 0.5) * cell;
      const cy = (row + 0.5) * cell;
      let n = 0;
      const bottom = Math.min(height, cy + half);
      const right = Math.min(width, cx + half);
      for (let y = Math.max(0, Math.floor(cy - half)); y < bottom; y += step) {
        const first = Math.max(0, Math.floor(cx - half));
        for (let x = first; x < right; x += step) {
          const i = y * width + x;
          if (!outside[i]) sample[n++] = plane[i];
        }
      }
      if (n < 30) continue;
      const sorted = sample.subarray(0, n).sort();
      const middle = quantile(sorted, 0.5);
      const at = row * columns + column;
      level[at] = middle;
      sigma[at] = Math.max(
        MIN_SIGMA,
        quantile(sorted, 0.84) - middle,
        // Dust pulls the low side down, so read it nearer the middle.
        (middle - quantile(sorted, 0.3)) / 0.52
      );
    }
  }
  // Cells under the holder take the nearest measured cell in their row.
  for (let row = 0; row < rows; row++) {
    for (const way of [1, -1]) {
      let last = -1;
      for (let k = 0; k < columns; k++) {
        const at = row * columns + (way > 0 ? k : columns - 1 - k);
        if (!Number.isNaN(level[at])) last = at;
        else if (last >= 0) {
          level[at] = level[last];
          sigma[at] = sigma[last];
        }
      }
    }
  }
  for (let at = 0; at < level.length; at++) {
    if (Number.isNaN(level[at])) {
      level[at] = at >= columns ? level[at - columns] : 0;
      sigma[at] = at >= columns ? sigma[at - columns] : MIN_SIGMA;
    }
  }
  return { columns, rows, cell, level, sigma };
}

function readGrid(
  { columns, rows, cell }: Grid,
  values: Plane,
  x: number,
  y: number
): number {
  const gx = clamp((x + 0.5) / cell - 0.5, 0, columns - 1);
  const gy = clamp((y + 0.5) / cell - 0.5, 0, rows - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const at = y0 * columns + x0;
  const right = x0 + 1 < columns ? 1 : 0;
  const down = y0 + 1 < rows ? columns : 0;
  const top = values[at] + (values[at + right] - values[at]) * fx;
  const low =
    values[at + down] + (values[at + down + right] - values[at + down]) * fx;
  return top + (low - top) * (gy - y0);
}

/** Finds the dips that are dust, and tells them from noise and picture. */
class DefectFinder {
  readonly mask: Mask;
  /** Pixels marked. */
  count = 0;
  /** Spots turned down. They stay marked to the end, so none is asked twice. */
  private readonly refused: number[][] = [];
  /** The defect being followed. */
  private spot: number[] = [];

  constructor(
    private readonly rgb: Uint16Array,
    /** Log red, a little smoothed. */
    private readonly red: Plane,
    private readonly dips: Plane,
    private readonly outside: Mask,
    private readonly width: number,
    private readonly grid: Grid,
    /** Infrared density per red density. */
    private readonly slope: number,
    private readonly reach: number,
    /** Pixels to a grain, one way. */
    private readonly grainSize: number
  ) {
    this.mask = new Uint8Array(dips.length);
  }

  async run(slicer: Slicer, span: Span): Promise<void> {
    const { dips, width } = this;
    await slicer.rows(dips.length / width, span, (y) => {
      for (let i = y * width; i < (y + 1) * width; i++) {
        if (dips[i] <= -MIN_SEED_DIP && this.isSeed(i)) this.follow(i);
      }
    });
    for (const spot of this.refused) for (const i of spot) this.mask[i] = 0;
  }

  private sigmaAt(i: number): number {
    const { grid, width } = this;
    return readGrid(grid, grid.sigma, i % width, Math.floor(i / width));
  }

  private isSeed(i: number): boolean {
    if (this.mask[i] || this.outside[i]) return false;
    return this.standsOut(i, FAINT_SIGMAS);
  }

  private standsOut(i: number, sigmas: number): boolean {
    const dip = -this.dips[i];
    const noise = sigmas * this.sigmaAt(i);
    return dip >= noise && dip >= noise + this.misfit(i);
  }

  /**
   * How far off the leak may be here. The passes never match to the pixel, so
   * just outside a darker part of the picture some of its leak is left over.
   * Dust is itself the darkest thing around, so this asks nothing more of it.
   */
  private misfit(i: number): number {
    const { red, reach, width } = this;
    let low = red[i];
    const x = i % width;
    const left = Math.min(reach, x);
    const right = Math.min(reach, width - 1 - x);
    for (let dy = -reach; dy <= reach; dy++) {
      const row = i + dy * width;
      if (row < 0 || row >= red.length) continue;
      for (let j = row - left; j <= row + right; j++) {
        if (red[j] < low) low = red[j];
      }
    }
    return (red[i] - low) * this.slope;
  }

  /** Marks a seed and the shallower dip around it. */
  private follow(seed: number): void {
    const { mask, width } = this;
    this.spot = [];
    this.visit(seed);
    for (let k = 0; k < this.spot.length; k++) {
      const at = this.spot[k];
      const x = at % width;
      if (x > 0) this.visit(at - 1);
      if (x < width - 1) this.visit(at + 1);
      if (at >= width) this.visit(at - width);
      if (at < mask.length - width) this.visit(at + width);
    }
    if (this.showsInColour()) this.count += this.spot.length;
    else this.refused.push(this.spot);
  }

  private visit(i: number): void {
    const { mask, dips } = this;
    if (mask[i] || this.outside[i] || dips[i] > -MIN_EDGE_DIP) return;
    if (dips[i] > -EDGE_SIGMAS * this.sigmaAt(i)) return;
    mask[i] = 1;
    this.spot.push(i);
  }

  /**
   * Whether the picture is darker where the spot is darker in infrared. Real
   * dust dims both, while chance and misfit do so in infrared alone. A spot
   * that cannot be told from grain needs no repair either.
   */
  private showsInColour(): boolean {
    const { spot, mask, dips, rgb, width, outside, reach } = this;
    const log = logTable();
    let deepest = 0;
    let left = width;
    let right = 0;
    let top = dips.length;
    let bottom = 0;
    for (const i of spot) {
      const x = i % width;
      deepest = Math.min(deepest, dips[i]);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, i - x);
      bottom = Math.max(bottom, i - x);
    }
    if (deepest < -Math.max(PLAIN_DIP, FILM_RANGE * this.slope)) return true;
    left = Math.max(0, left - reach);
    right = Math.min(width - 1, right + reach);
    top = Math.max(0, top - reach * width);
    bottom = Math.min(dips.length - width, bottom + reach * width);
    let n = 0;
    let sumX = 0;
    let sumY = 0;
    let xx = 0;
    let xy = 0;
    let yy = 0;
    let around = 0;
    let sumAround = 0;
    let squareAround = 0;
    for (let row = top; row <= bottom; row += width) {
      for (let i = row + left; i <= row + right; i++) {
        if (outside[i]) continue;
        // Around the spot infrared holds only noise, which blurs the match.
        const dip = mask[i] ? dips[i] : 0;
        const light = (log[rgb[i * 3]] + log[rgb[i * 3 + 1]]) / 2;
        n++;
        sumX += dip;
        sumY += light;
        xx += dip * dip;
        xy += dip * light;
        yy += light * light;
        if (mask[i]) continue;
        around++;
        sumAround += light;
        squareAround += light * light;
      }
    }
    xx -= sumX ** 2 / n;
    xy -= (sumX * sumY) / n;
    yy -= sumY ** 2 / n;
    const match = xy / Math.sqrt(xx * yy || 1);
    // Student's t of the match. Finer scans have no more grain, only more
    // pixels to each.
    const sample = n / this.grainSize ** 2;
    const t =
      match *
      Math.sqrt(Math.max(0, sample - 2) / Math.max(1e-6, 1 - match ** 2));
    const evidence = Math.hypot(deepest / this.sigmaAt(spot[0]), t);
    if (t <= MIN_MATCH || evidence <= MIN_EVIDENCE || xy >= MAX_GAIN * xx) {
      return false;
    }
    const isStrong = (i: number) =>
      dips[i] <= -MIN_SEED_DIP && this.standsOut(i, SEED_SIGMAS);
    if (spot.some(isStrong)) return true;
    return (
      deepest <= -MIN_FAINT_DIP &&
      xy > MIN_FAINT_GAIN * xx &&
      xy < MAX_FAINT_GAIN * xx &&
      squareAround / around - (sumAround / around) ** 2 < MAX_PLAIN ** 2
    );
  }
}

/** Solves `a * x = b` for a symmetric positive matrix, in place. */
function solve(a: Float64Array, b: Float64Array, n: number): Float64Array {
  for (let k = 0; k < n; k++) {
    for (let row = k + 1; row < n; row++) {
      const f = a[row * n + k] / a[k * n + k];
      if (f === 0) continue;
      for (let c = k; c < n; c++) a[row * n + c] -= f * a[k * n + c];
      b[row] -= f * b[k];
    }
  }
  for (let k = n - 1; k >= 0; k--) {
    for (let c = k + 1; c < n; c++) b[k] -= a[k * n + c] * b[c];
    b[k] /= a[k * n + k];
  }
  return b;
}

/** The pixels around a dip, as index offsets, and how each colour's dip is
 *  made from the infrared dips there. */
interface DipKernel {
  taps: Int32Array;
  weights: readonly [Float64Array, Float64Array, Float64Array];
}

/**
 * Infrared focuses on another plane than visible light, so its dust is softer
 * and shallower than the same dust in colour, and may sit a fraction of a
 * pixel off. A small filter per colour, fitted on this frame's own dust, turns
 * one into the other. With little dust to learn from it stays the plain ratio.
 */
async function fitKernel(
  rgb: Uint16Array,
  dips: Plane,
  mask: Mask,
  outside: Mask,
  width: number,
  height: number,
  radius: number,
  fraction: Shift,
  slicer: Slicer,
  span: Span
): Promise<DipKernel> {
  const log = logTable();
  const reach = Math.ceil(radius);
  const taps: number[] = [];
  const plain: number[] = [];
  // A finer scan holds no finer dust, so spread the taps instead of adding.
  const step = Math.max(1, Math.round(radius / 3.2));
  const first = -Math.floor(reach / step) * step;
  for (let dy = first; dy <= reach; dy += step) {
    for (let dx = first; dx <= reach; dx += step) {
      if (Math.hypot(dx, dy) > radius + 0.3) continue;
      taps.push(dy * width + dx);
      plain.push(
        Math.max(0, 1 - Math.abs(dx - fraction.x) / step) *
          Math.max(0, 1 - Math.abs(dy - fraction.y) / step)
      );
    }
  }
  const n = taps.length;
  const ring = 3 * reach;
  const samples: number[] = [];
  await slicer.rows(height - 2 * ring, [span[0], span[0]], (row) => {
    const start = (row + ring) * width;
    for (let i = start + ring; i < start + width - ring; i++) {
      if (mask[i] && !outside[i] && dips[i] > -0.35) samples.push(i);
    }
  });
  const stride = Math.max(1, Math.floor(samples.length / 60_000));
  const a = new Float64Array(n * n);
  const b = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  const around: number[] = [];
  for (let dy = -ring; dy <= ring; dy += reach) {
    for (let dx = -ring; dx <= ring; dx += reach) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) > reach) {
        around.push(dy * width + dx);
      }
    }
  }
  const values = new Float64Array(n);
  const used = Math.floor(samples.length / stride);
  await slicer.rows(used, span, (s) => {
    const i = samples[s * stride];
    const ends = [0, 0, 0];
    let square = 0;
    let found = 0;
    for (const by of around) {
      const j = i + by;
      if (mask[j] || outside[j]) continue;
      const green = log[rgb[j * 3 + 1]];
      ends[0] += log[rgb[j * 3]];
      ends[1] += green;
      ends[2] += log[rgb[j * 3 + 2]];
      square += green * green;
      found++;
    }
    if (found < 8) return;
    // Plain surroundings say most about the dust; detail says little.
    const spread = square / found - (ends[1] / found) ** 2;
    const weight = 1 / (0.003 + Math.max(0, spread));
    for (let k = 0; k < n; k++) values[k] = dips[i + taps[k]];
    for (let k = 0; k < n; k++) {
      const v = values[k] * weight;
      for (let c = k; c < n; c++) a[k * n + c] += v * values[c];
      for (let c = 0; c < 3; c++) {
        b[c][k] += v * (log[rgb[i * 3 + c]] - ends[c] / found);
      }
    }
  });
  for (let k = 0; k < n; k++) {
    for (let c = 0; c < k; c++) a[k * n + c] = a[c * n + k];
  }
  // Pull towards the plain ratio, with the weight of a few hundred pixels.
  const pull = 300;
  const weightsOf = (c: number) => {
    const matrix = a.slice();
    const right = b[c].slice();
    for (let k = 0; k < n; k++) {
      matrix[k * n + k] += pull;
      right[k] += pull * plain[k];
    }
    return solve(matrix, right, n);
  };
  return {
    taps: Int32Array.from(taps),
    weights: [weightsOf(0), weightsOf(1), weightsOf(2)],
  };
}

/** How far the fitted dip is trusted, as a share of the dip. */
const DIP_ERROR = 0.35;
/** How far fill and brightened picture may be apart, squared, in units of
 *  their joint variance, before the picture is believed. */
const FILL_DOUBT = 2;
/** The clean film around a spot is plain when its variance, log units squared,
 *  is under this, and holds picture detail from twice as much. */
const PLAIN_SPREAD = 0.002;
/** Variance of the fill by grain alone. */
const FILL_NOISE = 0.0005;
/** Directions looked at when filling, over half a turn. */
const DIRECTIONS = 8;

/** Rebuilds single pixels from the clean film around them. */
class Filler {
  /** Filled colour, log units. */
  readonly fill = [0, 0, 0];
  /** Matching film grain, log units. */
  readonly grain = [0, 0, 0];
  /** How far the two sides disagree along the directions used, squared. */
  spread = 0;
  /** How near the closest clean film comes to what shows through, squared. */
  nearest = 0;
  /** How plain the clean film all around is, 0..1. */
  plain = 0;

  private readonly log = logTable();
  private readonly ends = new Float64Array(DIRECTIONS * 2 * 4);
  /** Steps of every ray, x then y, as whole pixels. */
  private readonly steps: Int16Array;
  private readonly donors: number[] = [];
  private donor = 0;

  constructor(
    private readonly rgb: Uint16Array,
    /** Pixels that may not be read. */
    private readonly blocked: Mask,
    private readonly width: number,
    private readonly height: number,
    private readonly reach: number,
    grainReach: number
  ) {
    this.steps = new Int16Array(DIRECTIONS * 2 * reach * 2);
    for (let ray = 0; ray < DIRECTIONS * 2; ray++) {
      // Opposite rays sit side by side.
      const turn = ((ray >> 1) / DIRECTIONS + (ray & 1)) * Math.PI;
      for (let k = 0; k < reach; k++) {
        const at = (ray * reach + k) * 2;
        this.steps[at] = Math.round(Math.cos(turn) * (k + 1));
        this.steps[at + 1] = Math.round(Math.sin(turn) * (k + 1));
      }
    }
    for (let k = 0; k < 24; k++) {
      const far = grainReach * (0.4 + 0.6 * ((k * 0.618) % 1));
      const turn = k * 2.4;
      this.donors.push(
        Math.round(far * Math.cos(turn)),
        Math.round(far * Math.sin(turn))
      );
    }
  }

  /** Mean of the first clean pixels along a ray; its distance, or 0. */
  private look(x: number, y: number, ray: number) {
    const { rgb, log, ends, width, height, steps, reach, blocked } = this;
    const to = ray * 4;
    let found = 0;
    let distance = 0;
    ends[to] = ends[to + 1] = ends[to + 2] = 0;
    for (let k = 1; k <= reach && found < 3; k++) {
      const at = (ray * reach + k - 1) * 2;
      const px = x + steps[at];
      const py = y + steps[at + 1];
      if (px < 0 || py < 0 || px >= width || py >= height) break;
      const i = py * width + px;
      if (blocked[i]) continue;
      if (found === 0) distance = k;
      ends[to] += log[rgb[i * 3]];
      ends[to + 1] += log[rgb[i * 3 + 1]];
      ends[to + 2] += log[rgb[i * 3 + 2]];
      found++;
    }
    for (let c = 0; c < 3; c++) ends[to + c] /= found || 1;
    ends[to + 3] = distance;
  }

  private compare(end: number, seen: readonly number[]): void {
    let apart = 0;
    for (let c = 0; c < 3; c++) {
      apart += (this.ends[end + c] - seen[c]) ** 2 / 3;
    }
    this.nearest = Math.min(this.nearest, apart);
  }

  /**
   * Joins the clean film on either side of the defect. Directions whose two
   * ends agree count most, so an edge that runs under a hair is carried
   * across it instead of blurred. So do directions that lead to what still
   * shows through the dust, `seen`, or a thin stroke of a letter would be
   * filled from the paper on both sides of it. `error` is how far off `seen`
   * may be.
   */
  read(x: number, y: number, seen: readonly number[], error: number): boolean {
    const { ends, fill } = this;
    let total = 0;
    let disagree = 0;
    this.nearest = Infinity;
    fill[0] = fill[1] = fill[2] = 0;
    for (let k = 0; k < DIRECTIONS; k++) {
      const a = k * 8;
      const b = a + 4;
      this.look(x, y, k * 2);
      this.look(x, y, k * 2 + 1);
      const near = ends[a + 3];
      const far = ends[b + 3];
      if (near === 0 && far === 0) continue;
      if (near > 0) this.compare(a, seen);
      if (far > 0) this.compare(b, seen);
      let weight: number;
      let share: number;
      let differ = 0.1;
      if (near === 0 || far === 0) {
        weight = 0.01 / (near + far) ** 2;
        share = near === 0 ? 1 : 0;
      } else {
        differ = 0;
        for (let c = 0; c < 3; c++) {
          differ += (ends[a + c] - ends[b + c]) ** 2 / 3;
        }
        share = near / (near + far);
        let apart = 0;
        for (let c = 0; c < 3; c++) {
          const joined = ends[a + c] * (1 - share) + ends[b + c] * share;
          apart += (joined - seen[c]) ** 2 / 3;
        }
        weight =
          1 /
          ((near + far) ** 2 *
            (0.002 + differ) *
            (1 + apart / (error ** 2 + 0.003)) ** 2);
      }
      for (let c = 0; c < 3; c++) {
        fill[c] += weight * (ends[a + c] * (1 - share) + ends[b + c] * share);
      }
      disagree += weight * differ;
      total += weight;
    }
    if (total === 0) return false;
    for (let c = 0; c < 3; c++) fill[c] /= total;
    this.spread = disagree / total;
    this.plain = 1 - clamp(this.variance() / PLAIN_SPREAD - 1, 0, 1);
    return true;
  }

  /** Variance between the ends of all rays, mean of the three colours. */
  private variance(): number {
    const { ends } = this;
    let sum = 0;
    for (let c = 0; c < 3; c++) {
      let n = 0;
      let mean = 0;
      let square = 0;
      for (let end = 0; end < ends.length; end += 4) {
        if (ends[end + 3] === 0) continue;
        n++;
        mean += ends[end + c];
        square += ends[end + c] ** 2;
      }
      sum += square / n - (mean / n) ** 2;
    }
    return sum / 3;
  }

  /** Grain copied from plain clean film nearby. */
  readGrain(x: number, y: number): void {
    const { rgb, log, grain, width, height, donors, blocked } = this;
    const limit = 0.002 + 3 * this.spread;
    grain[0] = grain[1] = grain[2] = 0;
    for (let tries = 0; tries < donors.length / 2; tries++) {
      const at = (this.donor + tries) % (donors.length / 2);
      const px = x + donors[at * 2];
      const py = y + donors[at * 2 + 1];
      if (px < 2 || py < 2 || px >= width - 2 || py >= height - 2) continue;
      const i = py * width + px;
      if (blocked[i]) continue;
      let n = 0;
      let square = 0;
      const means = [0, 0, 0];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const j = i + dy * width + dx;
          if (blocked[j]) continue;
          const green = log[rgb[j * 3 + 1]];
          means[0] += log[rgb[j * 3]];
          means[1] += green;
          means[2] += log[rgb[j * 3 + 2]];
          square += green * green;
          n++;
        }
      }
      if (n < 15 || square / n - (means[1] / n) ** 2 > limit) continue;
      // Stay with one donor, so neighbours get neighbouring grain.
      this.donor = at;
      for (let c = 0; c < 3; c++) {
        grain[c] = log[rgb[i * 3 + c]] - means[c] / n;
      }
      return;
    }
  }
}

/**
 * Removes dust and hairs from a colour scan with the help of an infrared scan
 * of the same frame. Film dyes let infrared through and dust does not, so dark
 * spots in infrared are dust.
 *
 * Thin dust only dims the film: there the picture is brightened back by what
 * infrared says was lost, which keeps real detail. Where little light came
 * through, the spot is filled from the film around it, with matching grain.
 * Runs in short slices, and never changes its inputs.
 */
export async function removeDust(
  image: ScanImage,
  infrared: ScanImage,
  options: DustRemovalOptions = {}
): Promise<DustRemovalResult> {
  const { width, height, dpi, rgb } = image;
  if (infrared.width !== width || infrared.height !== height) {
    throw new RangeError('The infrared scan must be the size of the picture');
  }
  options.signal?.throwIfAborted();
  const slicer = new Slicer(options);
  const log = logTable();
  const pixels = width * height;
  const px = (mm: number) => Math.max(1, Math.round((mm * dpi) / 25.4));
  const unchanged = (
    shift: Shift,
    why?: 'skipped' | 'tooDusty' | 'misaligned'
  ): DustRemovalResult => {
    options.onProgress?.(1);
    return {
      image,
      repaired: 0,
      shift,
      skipped: why === 'skipped',
      tooDusty: why === 'tooDusty',
      misaligned: why === 'misaligned',
    };
  };

  // Log light of infrared (its three rows averaged) and of red.
  let light: Plane = new Float32Array(pixels);
  let red: Plane = new Float32Array(pixels);
  const counts = new Uint32Array(256);
  await slicer.rows(height, [0, 0.05], (y) => {
    for (let i = y * width; i < (y + 1) * width; i++) {
      const o = i * 3;
      const mean =
        (infrared.rgb[o] + infrared.rgb[o + 1] + infrared.rgb[o + 2]) / 3;
      counts[Math.floor(mean) >> 8]++;
      light[i] = log[Math.round(mean)];
      red[i] = log[rgb[o]];
    }
  });
  let brightest = 255;
  for (let seen = counts[255]; seen < pixels * 0.2 && brightest > 0;) {
    brightest--;
    seen += counts[brightest];
  }
  const level = Math.log(Math.max(1, brightest * 256));
  const dark = level + Math.log(HOLDER_LEVEL);

  // The holder, and the bare lamp in sprocket holes, are not picture.
  const holder = new Uint8Array(pixels);
  const bare = new Uint8Array(pixels);
  await slicer.rows(height, [0.05, 0.07], (y) => {
    for (let i = y * width; i < (y + 1) * width; i++) {
      if (light[i] < dark) holder[i] = 1;
      else if (
        rgb[i * 3] > BARE_LIGHT &&
        rgb[i * 3 + 1] > BARE_LIGHT &&
        rgb[i * 3 + 2] > BARE_LIGHT
      ) {
        bare[i] = 1;
      }
    }
  });
  const edges = await keepLarge(
    holder,
    width,
    height,
    px(HOLDER_SIZE),
    slicer,
    [0.07, 0.09]
  );
  const holes = await keepLarge(
    bare,
    width,
    height,
    px(HOLDER_SIZE / 2),
    slicer,
    [0.09, 0.11]
  );
  for (let i = 0; i < pixels; i++) edges[i] |= holes[i];
  markRim(light, edges, width, height, level, px(HOLDER_EDGE), px(HOLDER_SIZE));
  const outside = await grow(
    edges,
    width,
    height,
    px(HOLDER_MARGIN),
    slicer,
    [0.11, 0.14]
  );
  let film = 0;
  for (let i = 0; i < pixels; i++) film += 1 - outside[i];
  await slicer.pause(0.14);
  if (film === 0) return unchanged({ x: 0, y: 0 });

  // Line the passes up on their fine detail.
  const smooth = px(0.05);
  const lightMean = await boxBlur(
    light,
    width,
    height,
    smooth * 2,
    slicer,
    [0.14, 0.2]
  );
  const redMean = await boxBlur(
    red,
    width,
    height,
    smooth * 2,
    slicer,
    [0.2, 0.26]
  );
  await slicer.rows(height, [0.26, 0.28], (y) => {
    for (let i = y * width; i < (y + 1) * width; i++) {
      lightMean[i] = light[i] - lightMean[i];
      redMean[i] = red[i] - redMean[i];
    }
  });
  const found = await findShift(
    lightMean,
    redMean,
    outside,
    width,
    height,
    px(SHIFT_WINDOW),
    slicer,
    [0.28, 0.33]
  );
  const shift = found ?? { x: 0, y: 0 };
  const shiftX = Math.round(shift.x);
  const shiftY = Math.round(shift.y);
  const moved = lightMean;
  await slicer.rows(height, [0.33, 0.35], (y) => {
    const from = clamp(y + shiftY, 0, height - 1) * width;
    for (let x = 0; x < width; x++) {
      moved[y * width + x] = light[from + clamp(x + shiftX, 0, width - 1)];
    }
  });
  light = moved;

  // What the picture itself takes from infrared, then the slow unevenness of
  // the lamp. Each is measured with the other taken out.
  red = await boxBlur(red, width, height, px(0.02), slicer, [0.35, 0.42]);
  const cell = px(BACKGROUND_CELL);
  const fit = (uneven: Grid | null, span: Span) =>
    fitLeak(
      light,
      red,
      outside,
      width,
      height,
      px(LEAK_BLOCK),
      uneven,
      slicer,
      span
    );
  const measure = (plane: Plane, span: Span) =>
    measureGrid(plane, outside, width, height, cell, slicer, span);
  const first = await fit(null, [0.42, 0.43]);
  if (first.slope > MAX_LEAK) return unchanged(shift, 'skipped');
  const dips = redMean;
  const flatten = (table: Plane, span: Span) =>
    slicer.rows(height, span, (y) => {
      for (let i = y * width; i < (y + 1) * width; i++) {
        dips[i] = light[i] - leakAt(table, red[i]);
      }
    });
  await flatten(first.table, [0.43, 0.45]);
  const uneven = await measure(dips, [0.45, 0.47]);
  const second = await fit(uneven, [0.47, 0.48]);
  await flatten(second.table, [0.48, 0.5]);
  const grid = await measure(dips, [0.5, 0.51]);
  await slicer.rows(height, [0.51, 0.53], (y) => {
    for (let x = 0; x < width; x++) {
      dips[y * width + x] -= readGrid(grid, grid.level, x, y);
    }
  });

  const calm = await boxBlur(
    dips,
    width,
    height,
    px(SPECK_RADIUS),
    slicer,
    [0.53, 0.56]
  );
  const calmGrid = await measure(calm, [0.56, 0.57]);
  const finder = new DefectFinder(
    rgb,
    red,
    calm,
    outside,
    width,
    calmGrid,
    Math.max(second.slope, LEAST_LEAK),
    px(MISFIT_REACH),
    px(SPECK_RADIUS)
  );
  await finder.run(slicer, [0.57, 0.6]);
  const { mask: defects, count } = finder;
  if (count === 0) return unchanged(shift);
  if (count > film * MAX_DEFECT) return unchanged(shift, 'tooDusty');
  // Clean film may give nothing to line up by, and needs nothing either.
  if (!found) return unchanged(shift, 'misaligned');
  const mask = await grow(
    defects,
    width,
    height,
    px(MASK_MARGIN),
    slicer,
    [0.6, 0.65]
  );
  let covered = 0;
  for (let i = 0; i < pixels; i++) if (mask[i] && !outside[i]) covered++;
  if (covered > film * MAX_COVERED) return unchanged(shift, 'tooDusty');

  const radius = Math.max(1, (KERNEL_RADIUS * dpi) / 25.4);
  const kernel = await fitKernel(
    rgb,
    dips,
    defects,
    outside,
    width,
    height,
    radius,
    { x: shift.x - shiftX, y: shift.y - shiftY },
    slicer,
    [0.65, 0.75]
  );

  const blocked = mask;
  for (let i = 0; i < pixels; i++) blocked[i] |= outside[i];
  const out = new Uint16Array(rgb);
  const filler = new Filler(
    rgb,
    blocked,
    width,
    height,
    px(RAY_LENGTH),
    px(GRAIN_REACH)
  );
  const reach = Math.ceil(radius);
  const { taps, weights } = kernel;
  const loss = [0, 0, 0];
  /** The picture with the loss made good, log units. */
  const seen = [0, 0, 0];
  let changed = 0;
  await slicer.rows(height, [0.75, 1], (y) => {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!blocked[i] || outside[i]) continue;
      const inside =
        x >= reach && y >= reach && x < width - reach && y < height - reach;
      let deepest = dips[i];
      if (inside) {
        for (const by of taps) deepest = Math.min(deepest, dips[i + by]);
      }
      for (let c = 0; c < 3; c++) {
        loss[c] = 0;
        if (!inside) loss[c] = dips[i];
        else {
          for (let k = 0; k < taps.length; k++) {
            loss[c] += weights[c][k] * dips[i + taps[k]];
          }
        }
        // Dust only ever takes light away.
        loss[c] = Math.min(0, loss[c]);
      }
      // Beside a deep dip the fit is as unsure as in it.
      const error =
        Math.min(deepest, (loss[0] + loss[1] + loss[2]) / 3) * DIP_ERROR;
      let share = 0;
      for (let c = 0; c < 3; c++) seen[c] = log[rgb[i * 3 + c]] - loss[c];
      if (error < -0.015 && filler.read(x, y, seen, error)) {
        const { fill, plain } = filler;
        const unsure = error ** 2 + filler.spread + FILL_NOISE;
        let apart = 0;
        let darker = 0;
        for (let c = 0; c < 3; c++) {
          apart += (seen[c] - fill[c]) ** 2 / 3;
          darker += (fill[c] - seen[c]) / 3;
        }
        // The film still shows something here that the fill misses. Keep it if
        // there is more like it close by. Alone, it is what is left of dust.
        const detail =
          (1 - plain) *
          Math.max(0, apart - filler.nearest - FILL_DOUBT * unsure);
        // On plain film there is no detail to keep, so what is still darker
        // than all around shows how far the dip was off.
        const left =
          darker > 0 ? plain * Math.max(0, darker ** 2 - FILL_NOISE) : 0;
        share = (error ** 2 + left) / (unsure + left + detail);
        filler.readGrain(x, y);
      }
      const grain = Math.sqrt(1 - (1 - share) ** 2);
      let differs = false;
      for (let c = 0; c < 3; c++) {
        const o = i * 3 + c;
        const value = Math.exp(
          seen[c] * (1 - share) +
            filler.fill[c] * share +
            filler.grain[c] * grain
        );
        out[o] = Math.min(65_535, Math.round(value));
        if (out[o] !== rgb[o]) differs = true;
      }
      if (differs) changed++;
    }
  });
  options.onProgress?.(1);
  return {
    image: changed > 0 ? { ...image, rgb: out } : image,
    repaired: changed / pixels,
    shift,
    skipped: false,
    tooDusty: false,
    misaligned: false,
  };
}
