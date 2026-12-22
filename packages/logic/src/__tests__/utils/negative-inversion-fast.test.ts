import { describe, expect, it } from 'vitest';
import {
  byteToLinear,
  deriveCoefficients,
  type InversionCoefficients,
  invertImage,
  invertImageInto,
  invertImageReference,
  invertPixel,
  type NegativeFilmType,
  type RgbaImage,
} from '../../utils/negative-inversion';

/**
 * Every 8-bit value in each channel (the first 256 pixels sweep them), then
 * deterministic noise for mixed colours.
 */
function noiseImage(width: number, height: number, seed: number): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  let s = seed >>> 0;
  for (let p = 0; p < width * height; p++) {
    const i = p * 4;
    if (p < 256) {
      data[i] = p;
      data[i + 1] = 255 - p;
      data[i + 2] = (p * 7) & 255;
    } else {
      for (let c = 0; c < 3; c++) {
        s = (Math.imul(s, 1103515245) + 12345) >>> 0;
        data[i + c] = s >>> 24;
      }
    }
    data[i + 3] = 255;
  }
  return { width, height, data };
}

function coefficients(
  filmType: NegativeFilmType,
  adjustments: Parameters<typeof deriveCoefficients>[0]['adjustments'],
  neutral?: [number, number, number]
): InversionCoefficients {
  const bw = filmType === 'bw';
  return deriveCoefficients({
    statistics: {
      filmType,
      base: bw ? [0.8, 0.8, 0.8] : [0.75, 0.42, 0.2],
      densityLow: bw ? [0.12, 0.12, 0.12] : [0.1, 0.15, 0.2],
      densityHigh: bw ? [1.25, 1.25, 1.25] : [1.2, 1.3, 1.45],
      midtone: 0.45,
    },
    adjustments,
    neutral,
  });
}

const CASES: [string, InversionCoefficients][] = [
  ['C-41 defaults', coefficients('c41', {})],
  ['C-41 saturated', coefficients('c41', { saturation: 1.6 })],
  ['C-41 desaturated', coefficients('c41', { saturation: 0 })],
  [
    'C-41 filtered and pushed',
    coefficients('c41', {
      exposure: 1.5,
      contrast: 1.8,
      warmth: 0.4,
      tint: -0.3,
    }),
  ],
  ['C-41 neutral-picked', coefficients('c41', {}, [0.05, -0.02, -0.03])],
  ['C-41 dark and flat', coefficients('c41', { exposure: -3, contrast: 0.2 })],
  ['B&W defaults', coefficients('bw', {})],
  ['B&W hard', coefficients('bw', { exposure: -1, contrast: 2.5 })],
  [
    'B&W with uneven channels',
    {
      ...coefficients('bw', {}),
      densityLow: [0.1, 0.12, 0.14],
      densityHigh: [1.2, 1.25, 1.3],
    },
  ],
];

describe('invertImage fast pass', () => {
  const image = noiseImage(97, 61, 7);

  it.each(CASES)(
    'matches the per-pixel reference byte for byte: %s',
    (_, coeffs) => {
      expect(invertImage(image, coeffs)).toEqual(
        invertImageReference(image, coeffs)
      );
    }
  );

  it('matches the reference with dither, byte for byte', () => {
    const offsets = Array.from({ length: 16 }, (_, k) => (k / 16 - 0.47) / 255);
    const coeffs = CASES[1][1];
    const out = new Uint8ClampedArray(image.data.length);
    invertImageInto(image, coeffs, out, { size: 4, offsets });
    for (let row = 0; row < image.height; row++) {
      for (let column = 0; column < image.width; column++) {
        const i = (row * image.width + column) * 4;
        const dither = offsets[(row % 4) * 4 + (column % 4)];
        const rgb = invertPixel(
          [
            byteToLinear(image.data[i]),
            byteToLinear(image.data[i + 1]),
            byteToLinear(image.data[i + 2]),
          ],
          coeffs
        );
        for (let c = 0; c < 3; c++) {
          const expected = Math.round(
            Math.max(0, Math.min(1, rgb[c] + dither)) * 255
          );
          if (out[i + c] !== expected) {
            expect({ row, column, c, got: out[i + c] }).toEqual({
              row,
              column,
              c,
              got: expected,
            });
          }
        }
      }
    }
  });

  it('reads non-byte input the way byteToLinear does', () => {
    const data = [-20, 300.4, 127.5, 255, 0.49, 254.6, 12, 99];
    const odd = { width: 2, height: 1, data };
    for (const [, coeffs] of CASES) {
      expect(invertImage(odd, coeffs)).toEqual(
        invertImageReference(odd, coeffs)
      );
    }
  });

  it('can write over its own source buffer', () => {
    const coeffs = CASES[0][1];
    const copy = { ...image, data: Uint8ClampedArray.from(image.data) };
    invertImageInto(copy, coeffs, copy.data);
    expect(copy.data).toEqual(invertImageReference(image, coeffs));
  });
});
