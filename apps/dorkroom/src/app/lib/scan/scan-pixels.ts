import {
  fitLongEdge,
  linearToSrgb,
  type PixelRect,
  type PixelSize,
} from '@dorkroom/logic';
import type { ScanImage } from '../scanner/types';

/** Linear RGB samples, 16 bits each. */
type Samples = Uint16Array<ArrayBuffer>;

/** Yield to the event loop so the page can paint and answer input. */
export function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** Pixels handled between two yields: a few hundredths of a second. */
export const PIXELS_PER_STEP = 1 << 19;

/** Reads rows of a region of a scan at an output size, top to bottom. */
export type RowReader = (rows: number) => Samples;

/**
 * Read `region` of a scan at `size`, a band of rows at a time. Shrinking
 * averages the exact area each output pixel covers, in linear light, so
 * brightness is kept; at the region's own size the samples pass through.
 */
export function readRegion(
  scan: Pick<ScanImage, 'width' | 'rgb'>,
  region: PixelRect,
  size: PixelSize
): RowReader {
  const samplesPerRow = size.width * 3;
  let next = 0;

  if (size.width === region.width && size.height === region.height) {
    return (rows) => {
      const count = Math.min(rows, size.height - next);
      const out = new Uint16Array(count * samplesPerRow);
      for (let row = 0; row < count; row++) {
        const from = ((region.y + next + row) * scan.width + region.x) * 3;
        out.set(
          scan.rgb.subarray(from, from + samplesPerRow),
          row * samplesPerRow
        );
      }
      next += count;
      return out;
    };
  }

  const scaleX = region.width / size.width;
  const scaleY = region.height / size.height;
  const sourceRow = new Float64Array(samplesPerRow);
  let loadedRow = -1;
  /** One source row, averaged across to the output's width. */
  const loadRow = (y: number) => {
    if (y === loadedRow) return;
    loadedRow = y;
    const start = ((region.y + y) * scan.width + region.x) * 3;
    for (let column = 0; column < size.width; column++) {
      const from = column * scaleX;
      const to = Math.min(region.width, from + scaleX);
      let r = 0;
      let g = 0;
      let b = 0;
      for (let x = Math.floor(from); x < to; x++) {
        const weight = Math.min(to, x + 1) - Math.max(from, x);
        const i = start + x * 3;
        r += weight * scan.rgb[i];
        g += weight * scan.rgb[i + 1];
        b += weight * scan.rgb[i + 2];
      }
      sourceRow[column * 3] = r / (to - from);
      sourceRow[column * 3 + 1] = g / (to - from);
      sourceRow[column * 3 + 2] = b / (to - from);
    }
  };

  const sums = new Float64Array(samplesPerRow);
  return (rows) => {
    const count = Math.min(rows, size.height - next);
    const out = new Uint16Array(count * samplesPerRow);
    for (let row = 0; row < count; row++) {
      const from = (next + row) * scaleY;
      const to = Math.min(region.height, from + scaleY);
      sums.fill(0);
      for (let y = Math.floor(from); y < to; y++) {
        const weight = Math.min(to, y + 1) - Math.max(from, y);
        loadRow(y);
        for (let i = 0; i < samplesPerRow; i++) {
          sums[i] += weight * sourceRow[i];
        }
      }
      for (let i = 0; i < samplesPerRow; i++) {
        out[row * samplesPerRow + i] = Math.round(sums[i] / (to - from));
      }
    }
    next += count;
    return out;
  };
}

/**
 * A scan turned a quarter clockwise, sample for sample, for frames shot with
 * the camera held upright.
 */
export async function rotateScan(scan: ScanImage): Promise<ScanImage> {
  const { width, height, rgb } = scan;
  const turned = new Uint16Array(rgb.length);
  const rows = Math.max(1, Math.floor(PIXELS_PER_STEP / width));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 3;
      const to = (x * height + height - 1 - y) * 3;
      turned[to] = rgb[from];
      turned[to + 1] = rgb[from + 1];
      turned[to + 2] = rgb[from + 2];
    }
    if (y % rows === rows - 1) await nextTask();
  }
  return { ...scan, width: height, height: width, rgb: turned };
}

/** Linear 16-bit samples with their size. */
export interface Linear16Pixels extends PixelSize {
  linear16: Samples;
}

/** `pixels` scaled so the long edge is at most `longEdge`, in linear light. */
export function downscaleLinear16(
  pixels: Linear16Pixels,
  longEdge: number
): Linear16Pixels {
  const { width, height, linear16 } = pixels;
  const size = fitLongEdge(pixels, longEdge);
  const region = { x: 0, y: 0, width, height };
  const read = readRegion({ width, rgb: linear16 }, region, size);
  return { ...size, linear16: read(size.height) };
}

/** sRGB byte of every 16-bit linear sample, built on first use. */
let srgbBytes: Uint8Array | null = null;

function srgbByteTable(): Uint8Array {
  if (!srgbBytes) {
    srgbBytes = new Uint8Array(65_536);
    for (let v = 0; v < 65_536; v++) {
      srgbBytes[v] = Math.round(linearToSrgb(v / 65_535) * 255);
    }
  }
  return srgbBytes;
}

/** A scan scaled down for the screen: its samples, and bytes to draw. */
export interface ScanProxy {
  linear16: Samples;
  pixels: ImageData;
}

/** Scale a scan so its long edge is at most `longEdge`, yielding as it goes. */
export async function buildScanProxy(
  scan: ScanImage,
  longEdge: number
): Promise<ScanProxy> {
  const size = fitLongEdge(scan, longEdge);
  const region = { x: 0, y: 0, width: scan.width, height: scan.height };
  const read = readRegion(scan, region, size);
  const rows = Math.max(
    1,
    Math.floor((PIXELS_PER_STEP * size.height) / (scan.width * scan.height))
  );
  const bytes = srgbByteTable();
  const linear16 = new Uint16Array(size.width * size.height * 3);
  const pixels = new ImageData(size.width, size.height);
  for (let y = 0; y < size.height; y += rows) {
    const band = read(rows);
    const first = y * size.width;
    linear16.set(band, first * 3);
    for (let p = 0; p * 3 < band.length; p++) {
      const o = (first + p) * 4;
      pixels.data[o] = bytes[band[p * 3]];
      pixels.data[o + 1] = bytes[band[p * 3 + 1]];
      pixels.data[o + 2] = bytes[band[p * 3 + 2]];
      pixels.data[o + 3] = 255;
    }
    await nextTask();
  }
  return { linear16, pixels };
}

/**
 * Linear light (of 65535) under which a line's median pixel is the opaque
 * holder. It is more than 2.5 density below an orange base's green layer, so
 * a whole line of picture falls under it only if it is solid highlight.
 */
const HOLDER_LIGHT = 100;

/** Most of a side that may be holder; more than this is taken for picture. */
const MAX_HOLDER_SHARE = 0.2;

/** Trimmed past the holder's edge, for its soft shadow on the film. */
const HOLDER_MARGIN = 0.008;

/**
 * The part of a scanner frame inside the holder's black edges, in proxy
 * pixels. The holder is as dense as the blackest highlight, so statistics
 * that included it would print the picture far too dark.
 */
export function findScanFrame({ linear16, pixels }: ScanProxy): PixelRect {
  const { width, height } = pixels;
  const green = (x: number, y: number) => linear16[(y * width + x) * 3 + 1];
  const isHolder = (length: number, at: (k: number) => number) => {
    let dark = 0;
    for (let k = 0; k < length; k++) if (at(k) < HOLDER_LIGHT) dark++;
    return dark * 2 > length;
  };
  /** Lines to trim from one end, walking inwards while they are holder. */
  const trim = (lines: number, holder: (line: number) => boolean) => {
    const limit = Math.floor(lines * MAX_HOLDER_SHARE);
    let n = 0;
    while (n < limit && holder(n)) n++;
    return n === 0 || n === limit ? 0 : n + Math.ceil(lines * HOLDER_MARGIN);
  };
  const column = (x: number) => isHolder(height, (y) => green(x, y));
  const row = (y: number) => isHolder(width, (x) => green(x, y));
  const left = trim(width, column);
  const right = trim(width, (n) => column(width - 1 - n));
  const top = trim(height, row);
  const bottom = trim(height, (n) => row(height - 1 - n));
  return {
    x: left,
    y: top,
    width: width - left - right,
    height: height - top - bottom,
  };
}
