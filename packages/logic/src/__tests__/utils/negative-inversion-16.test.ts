import { describe, expect, it } from 'vitest';
import {
  analyzeNegative,
  AUTO_BASE_MIN_CONFIDENCE,
  createLinear16Inverter,
  deriveCoefficients,
  detectFilmBase,
  type InversionCoefficients,
  invertImage,
  invertPixel,
  linearToSrgb,
  type NegativeFilmType,
  type Rgb,
  type RgbaImage,
  samplePatch,
} from '../../utils/negative-inversion';

/** C-41 base and B&W base as a calibrated scanner reads them. */
const ORANGE: Rgb = [0.62, 0.27, 0.13];
const GREY: Rgb = [0.55, 0.55, 0.55];

interface Scan extends RgbaImage {
  linear16: Uint16Array;
}

/** A scan whose pixel (x, y) has the linear colour `paint` gives, as the app
 *  hands one over: 16-bit samples plus the bytes the screen shows. */
function makeScan(
  width: number,
  height: number,
  paint: (x: number, y: number) => Rgb
): Scan {
  const linear16 = new Uint16Array(width * height * 3);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;
      paint(x, y).forEach((v, c) => {
        linear16[pixel * 3 + c] = Math.round(v * 65_535);
        data[pixel * 4 + c] = Math.round(linearToSrgb(v) * 255);
      });
      data[pixel * 4 + 3] = 255;
    }
  }
  return { data, width, height, linear16 };
}

const throughFilm = (base: Rgb, density: number): Rgb => [
  base[0] * 10 ** -density,
  base[1] * 10 ** -density,
  base[2] * 10 ** -density,
];

function coefficients(
  image: RgbaImage,
  filmType: NegativeFilmType,
  base: Rgb,
  adjustments = {}
): InversionCoefficients {
  return deriveCoefficients({
    statistics: analyzeNegative({ image, filmType, base }),
    adjustments,
  });
}

const invert16 = (scan: Scan, coeffs: InversionCoefficients) => {
  const out = new Uint16Array(scan.linear16.length);
  createLinear16Inverter(coeffs)(scan.linear16, out);
  return out;
};

describe('createLinear16Inverter', () => {
  const ramp = (base: Rgb) =>
    makeScan(512, 1, (x) => throughFilm(base, (3 * x) / 511));

  it.each([
    ['c41', ORANGE, { saturation: 1 }],
    ['c41', ORANGE, { saturation: 1.4, warmth: 0.3, tint: -0.2 }],
    ['bw', GREY, { contrast: 1.3, exposure: 0.5 }],
  ] as const)(
    'is invertPixel to within a 16-bit code value (%s, %o)',
    (filmType, base, adjustments) => {
      const scan = ramp(base);
      const coeffs = coefficients(scan, filmType, base, adjustments);
      const out = invert16(scan, coeffs);
      for (let i = 0; i < out.length; i += 3) {
        const expected = invertPixel(
          [
            scan.linear16[i] / 65_535,
            scan.linear16[i + 1] / 65_535,
            scan.linear16[i + 2] / 65_535,
          ],
          coeffs
        );
        expected.forEach((v, c) => {
          expect(Math.abs(out[i + c] - v * 65_535)).toBeLessThanOrEqual(1);
        });
      }
    }
  );

  it('can write over its own source', () => {
    const scan = ramp(ORANGE);
    const coeffs = coefficients(scan, 'c41', ORANGE);
    const apart = invert16(scan, coeffs);
    createLinear16Inverter(coeffs)(scan.linear16, scan.linear16);
    expect(scan.linear16).toEqual(apart);
  });

  it('keeps the dense highlights apart that 8 bits collapse', () => {
    // A dense negative: 64 highlight tones between 2.0 and 2.4 above base.
    const tones = 64;
    const scan = makeScan(tones, 1, (x) =>
      throughFilm(ORANGE, 2 + (0.4 * x) / (tones - 1))
    );
    const coeffs: InversionCoefficients = {
      filmType: 'c41',
      base: ORANGE,
      densityLow: [0, 0, 0],
      densityHigh: [2.4, 2.4, 2.4],
      offset: [0, 0, 0],
      grade: 2.2,
      pivot: 1.15,
      saturation: 1,
    };
    const blue = (values: ArrayLike<number>, step: number) =>
      new Set(Array.from({ length: tones }, (_, x) => values[x * step + 2]))
        .size;

    // In the blue layer the whole range is two or three 8-bit code values.
    expect(blue(scan.data, 4)).toBeLessThanOrEqual(4);
    expect(blue(invertImage(scan, coeffs), 4)).toBeLessThanOrEqual(4);
    // At 16 bits at least half the tones are still distinct, and in order.
    const positive = invert16(scan, coeffs);
    expect(blue(positive, 3)).toBeGreaterThanOrEqual(tones / 2);
    for (let x = 1; x < tones; x++) {
      expect(positive[x * 3 + 2]).toBeGreaterThanOrEqual(
        positive[(x - 1) * 3 + 2]
      );
    }
  });

  it.each([
    ['c41', ORANGE],
    ['bw', GREY],
  ] as const)(
    'agrees with the 8-bit pass on ordinary tones (%s)',
    (filmType, base) => {
      const scan = makeScan(256, 1, (x) => throughFilm(base, x / 255));
      const coeffs = coefficients(scan, filmType, base);
      const wide = invert16(scan, coeffs);
      const narrow = invertImage(scan, coeffs);
      for (let x = 0; x < 256; x++) {
        for (const c of [0, 1, 2]) {
          // One input code value, rounded, moves the output at most this far.
          const linear = scan.linear16[x * 3 + c] / 65_535;
          const byte = linearToSrgb(linear) * 255;
          const slack = 1 + 100 / Math.max(byte, 1);
          expect(
            Math.abs(wide[x * 3 + c] / 257 - narrow[x * 4 + c])
          ).toBeLessThanOrEqual(slack);
        }
      }
    }
  );
});

describe('statistics of a scan', () => {
  it('measures the highlight density that bytes only approximate', () => {
    // A dense but ordinary frame, its blue layer a few bytes deep.
    const scan = makeScan(200, 200, (x) =>
      throughFilm(ORANGE, (2.3 * x) / 199)
    );
    const measured = analyzeNegative({
      image: scan,
      filmType: 'c41',
      base: ORANGE,
    });
    // Neutral film: every layer's highlight is the same density.
    const [r, , b] = measured.densityHigh;
    expect(r).toBeGreaterThan(2);
    expect(Math.abs(r - b)).toBeLessThan(0.01);
    const bytes = analyzeNegative({
      image: { data: scan.data, width: 200, height: 200 },
      filmType: 'c41',
      base: ORANGE,
    });
    expect(
      Math.abs(bytes.densityHigh[0] - bytes.densityHigh[2])
    ).toBeGreaterThan(0.01);
  });

  it('samples a patch from the 16-bit values', () => {
    const scan = makeScan(20, 20, () => [0.1234, 0.02, 0.0015]);
    const rgb = samplePatch(scan, 10, 10, 9);
    expect(rgb?.[0]).toBeCloseTo(0.1234, 4);
    expect(rgb?.[2]).toBeCloseTo(0.0015, 4);
  });
});

describe('detectFilmBase on scanner frames', () => {
  /** A 300 x 200 frame: black holder, then an optional strip, then picture. */
  const frame = (base: Rgb, strip: Rgb | null, thinnest = 0.1) =>
    makeScan(300, 200, (x, y) => {
      if (x < 12 || x >= 288 || y < 8 || y >= 192) return [3e-4, 2e-4, 2e-4];
      if (strip && x < 30) return strip;
      const t = ((x * 7 + y * 13) % 97) / 96;
      return throughFilm(base, thinnest + 1.5 * t);
    });

  const near = (rgb: Rgb | undefined, base: Rgb, within: number) =>
    rgb?.forEach((v, c) => {
      expect(Math.abs(Math.log10(v / base[c]))).toBeLessThan(within);
    });

  it.each([
    ['c41', ORANGE],
    ['bw', GREY],
  ] as const)(
    'finds a clear rebate inside black holder edges (%s)',
    (film, base) => {
      const found = detectFilmBase(frame(base, base), film);
      near(found?.rgb, base, 0.01);
      expect(found?.confidence).toBeGreaterThanOrEqual(
        AUTO_BASE_MIN_CONFIDENCE
      );
    }
  );

  it.each([
    ['c41', ORANGE],
    ['bw', GREY],
  ] as const)('never takes the bare lamp for film (%s)', (film, base) => {
    const found = detectFilmBase(frame(base, [0.97, 0.98, 0.96], 0), film);
    near(found?.rgb, base, 0.15);
  });

  it('keeps a bright B&W rebate that stands apart from the picture', () => {
    // On a light-table photo this gap would read as unclipped table light.
    const clear: Rgb = [0.8, 0.8, 0.8];
    const found = detectFilmBase(frame(clear, clear, 0.5), 'bw');
    near(found?.rgb, clear, 0.01);
  });

  it('without a rebate takes the thinnest film, a little denser than base', () => {
    const found = detectFilmBase(frame(ORANGE, null, 0.1), 'c41');
    near(found?.rgb, ORANGE, 0.25);
  });
});
