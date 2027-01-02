import {
  createLinear16Inverter,
  type DitherMatrix,
  type InversionCoefficients,
  invertImageInto,
  type RgbaImage,
} from '@dorkroom/logic';
import { DITHER_AMOUNT, orderedDither } from './inversion-shader';

/** The shader's 4x4 ordered dither, scaled by `amount`. */
function ditherMatrix(amount: number): DitherMatrix {
  const offsets: number[] = [];
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      offsets.push(orderedDither(column, row) * amount);
    }
  }
  return { size: 4, offsets };
}

/**
 * The CPU fallback for browsers without WebGL: the reference inversion, then
 * the shader's ordered dither before quantizing to 8 bits. With a zero dither
 * amount the output is byte for byte `invertImage`.
 *
 * `out` may be the source's own buffer: each pixel is read before it is
 * written.
 */
export function invertPixelsDithered(
  source: RgbaImage,
  coeffs: InversionCoefficients,
  out: Uint8ClampedArray,
  ditherAmount = DITHER_AMOUNT
): void {
  invertImageInto(source, coeffs, out, ditherMatrix(ditherAmount));
}

/**
 * Inverted 16-bit samples as 8-bit canvas pixels, rounded here for the first
 * time, with the shader's dither. The preview and the export both end here.
 *
 * @param top Row of the picture that `rgb` starts at, to place the dither.
 */
export function ditherToBytes(
  rgb: Uint16Array,
  width: number,
  top: number,
  out: Uint8ClampedArray
): void {
  for (let p = 0; p * 3 < rgb.length; p++) {
    const row = top + Math.floor(p / width);
    const dither = orderedDither(p % width, row) * DITHER_AMOUNT * 255;
    // The clamped array clamps and rounds.
    out[p * 4] = rgb[p * 3] / 257 + dither;
    out[p * 4 + 1] = rgb[p * 3 + 1] / 257 + dither;
    out[p * 4 + 2] = rgb[p * 3 + 2] / 257 + dither;
    out[p * 4 + 3] = 255;
  }
}

/** The CPU fallback for a film scan's linear 16-bit samples. */
export function invertLinear16Dithered(
  rgb: Uint16Array,
  width: number,
  coeffs: InversionCoefficients,
  out: Uint8ClampedArray
): void {
  const positive = new Uint16Array(rgb.length);
  createLinear16Inverter(coeffs)(rgb, positive);
  ditherToBytes(positive, width, 0, out);
}
