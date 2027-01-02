import type { ScanImage } from './types';

/** The three colour rows of the sensor sit 1/300 inch apart, so one spot on
 *  the film passes them one after another. Measured from recorded scans:
 *  4, 12 and 24 lines at 600, 1800 and 3600 dpi. */
const COLOUR_ROW_GAPS_PER_INCH = 300;

/**
 * Turns the scanner's lines into a picture: puts the three colours of each
 * spot back together and averages line pairs, as the scanner reads twice as
 * many lines as pixels. It also flips the picture left to right, because the
 * sensor sees the film from behind. Values stay linear.
 */
export function alignAndHalve(
  raw: Uint8Array,
  { dpi, width, lines }: { dpi: number; width: number; lines: number }
): ScanImage {
  const gap = (2 * dpi) / COLOUR_ROW_GAPS_PER_INCH;
  const height = Math.floor((lines - 2 * gap) / 2);
  const stride = width * 6;
  const rgb = new Uint16Array(width * height * 3);
  for (let colour = 0; colour < 3; colour++) {
    for (let y = 0; y < height; y++) {
      let from = (2 * y + colour * gap) * stride + colour * 2;
      let to = ((y + 1) * width - 1) * 3 + colour;
      for (let x = 0; x < width; x++) {
        const upper = raw[from] | (raw[from + 1] << 8);
        const lower = raw[from + stride] | (raw[from + stride + 1] << 8);
        rgb[to] = (upper + lower + 1) >> 1;
        from += 6;
        to -= 3;
      }
    }
  }
  return { width, height, dpi, rgb };
}
