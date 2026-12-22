import {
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
