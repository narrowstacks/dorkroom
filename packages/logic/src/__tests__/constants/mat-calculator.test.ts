import { describe, expect, it, vi } from 'vitest';
import {
  bestFitBorders,
  bottomWeightFor,
  calculateMatLayout,
  formatSignedMatValue,
  makeMatFormatter,
  MAT_CALCULATOR_DEFAULTS,
  parseMatInput,
  toFraction,
  toFractionInput,
} from '../../constants/mat-calculator';

describe('mat calculator logic', () => {
  describe('parseMatInput', () => {
    it('stays fast on long runs of spaces (no polynomial backtracking)', () => {
      const start = performance.now();
      expect(parseMatInput(`3${' '.repeat(50_000)}x`)).toBeNaN();
      expect(performance.now() - start).toBeLessThan(200);
    });

    it('parses decimals', () => {
      expect(parseMatInput('1.5')).toBe(1.5);
      expect(parseMatInput('16')).toBe(16);
      expect(parseMatInput('0')).toBe(0);
    });

    it('parses a comma decimal separator (#318)', () => {
      expect(parseMatInput('1,5')).toBe(1.5);
      expect(parseMatInput('12,75')).toBe(12.75);
      expect(parseMatInput(' 30,5 ')).toBe(30.5);
      expect(parseMatInput('12,5"')).toBe(12.5);
    });

    it('strips a trailing inch mark', () => {
      expect(parseMatInput('11"')).toBe(11);
      expect(parseMatInput('1.5"')).toBe(1.5);
    });

    // #340: these all used to fall through to parseFloat and truncate.
    it.each([
      ['3-1/2', 3.5],
      ['3 - 1/2', 3.5],
      ['3–1/2', 3.5],
      ['3 – 1/2', 3.5],
      ['2.5”', 2.5],
      ['.125”', 0.125],
      ['3 1/2”', 3.5],
      ['3 1/2“', 3.5],
      ['3 1/2′′', 3.5],
      ["3 1/2''", 3.5],
      ['3 1/2"', 3.5],
      ['3 1/2″', 3.5],
      ['3 1/2 in', 3.5],
      ['3in', 3],
      ['1/4"', 0.25],
      ['3½', 3.5],
      ['3 ½', 3.5],
      ['3½"', 3.5],
      ['½', 0.5],
      ['2¼', 2.25],
      ['2¾', 2.75],
      ['1⅛', 1.125],
      ['1⅜', 1.375],
      ['1⅝', 1.625],
      ['1⅞', 1.875],
      ['⅓', 1 / 3],
      ['⅔', 2 / 3],
      ['⅙', 1 / 6],
      ['20,5', 20.5],
      ['20,5 in', 20.5],
    ])('parses %s as %d', (input, expected) => {
      expect(parseMatInput(input)).toBeCloseTo(expected, 10);
    });

    it.each([
      '3abc',
      '3 1/0',
      '1/0',
      '',
      '"',
      '3 1/2 abc',
      '3-',
      '3--1/2',
      '3½½',
      '½3',
      '3.5.1',
      '1,234.5',
    ])('rejects %j', (input) => {
      expect(parseMatInput(input)).toBeNaN();
    });

    it('parses simple fractions', () => {
      expect(parseMatInput('1/4')).toBe(0.25);
      expect(parseMatInput('3/4')).toBe(0.75);
      expect(parseMatInput('1/16')).toBeCloseTo(0.0625, 10);
    });

    it('parses mixed numbers', () => {
      expect(parseMatInput('1 1/2')).toBe(1.5);
      expect(parseMatInput('3 3/4')).toBe(3.75);
      expect(parseMatInput('2 15/16')).toBeCloseTo(2.9375, 10);
    });

    it('passes through numeric input unchanged', () => {
      expect(parseMatInput(2.5)).toBe(2.5);
    });

    it('reads a hyphenated border into the layout (#340)', () => {
      const layout = calculateMatLayout({
        ...MAT_CALCULATOR_DEFAULTS,
        borderTop: '3-1/2',
      });
      expect(layout.bt).toBe(3.5);
      expect(layout.windowH).toBe(13);
    });

    it('marks the layout invalid when a border does not parse', () => {
      const layout = calculateMatLayout({
        ...MAT_CALCULATOR_DEFAULTS,
        borderTop: '3abc',
      });
      expect(layout.valid).toBe(false);
    });

    it('marks the layout invalid when a typed reveal does not parse', () => {
      const layout = calculateMatLayout({
        ...MAT_CALCULATOR_DEFAULTS,
        reveal: '1/8abc',
      });
      expect(layout.revealValid).toBe(false);
      expect(layout.valid).toBe(false);
    });

    it.each(['', '   '])('treats an empty reveal %j as none', (reveal) => {
      const layout = calculateMatLayout({ ...MAT_CALCULATOR_DEFAULTS, reveal });
      expect(layout.revealValid).toBe(true);
      expect(layout.revVal).toBe(0);
      expect(layout.valid).toBe(true);
    });

    it('returns NaN for empty, nullish, or unparseable input', () => {
      expect(parseMatInput('')).toBeNaN();
      expect(parseMatInput('   ')).toBeNaN();
      expect(parseMatInput('abc')).toBeNaN();
      // @ts-expect-error — exercising the null guard
      expect(parseMatInput(null)).toBeNaN();
    });
  });

  describe('toFraction', () => {
    it('reduces to the simplest sixteenth', () => {
      expect(toFraction(3.5)).toBe('3 1/2"');
      expect(toFraction(0.25)).toBe('1/4"');
      expect(toFraction(0.75)).toBe('3/4"');
      expect(toFraction(3.0625)).toBe('3 1/16"');
    });

    it('formats whole numbers and zero', () => {
      expect(toFraction(16)).toBe('16"');
      expect(toFraction(0)).toBe('0"');
    });

    it('rounds to the nearest sixteenth, carrying to the next whole', () => {
      expect(toFraction(0.1)).toBe('1/8"'); // 0.1 → nearest 1/16 is 2/16
      expect(toFraction(3.97)).toBe('4"'); // rounds up past 15/16
    });

    it('honors a custom denominator', () => {
      expect(toFraction(0.5, 8)).toBe('1/2"');
    });

    it('returns empty string for NaN or negative values', () => {
      expect(toFraction(NaN)).toBe('');
      expect(toFraction(-1)).toBe('');
    });
  });

  describe('toFractionInput', () => {
    it('drops the trailing inch mark', () => {
      expect(toFractionInput(3.5)).toBe('3 1/2');
      expect(toFractionInput(0.25)).toBe('1/4');
      expect(toFractionInput(16)).toBe('16');
    });

    it('round-trips through parseMatInput', () => {
      expect(parseMatInput(toFractionInput(2.75))).toBeCloseTo(2.75, 10);
    });
  });

  describe('makeMatFormatter', () => {
    it('formats values as fractions when valid', () => {
      expect(makeMatFormatter(true)(3.5)).toBe('3 1/2"');
    });

    it('returns the placeholder when invalid or NaN', () => {
      expect(makeMatFormatter(false)(3.5)).toBe('· · ·');
      expect(makeMatFormatter(true)(NaN)).toBe('· · ·');
    });

    it('uses an injected formatter for the value, still in inches', () => {
      const cm = (inches: number) => `${(inches * 2.54).toFixed(1)}cm`;
      expect(makeMatFormatter(true, cm)(3.5)).toBe('8.9cm');
    });

    it('keeps the placeholder ahead of an injected formatter', () => {
      const shout = vi.fn(() => 'NOPE');
      expect(makeMatFormatter(false, shout)(3.5)).toBe('· · ·');
      expect(makeMatFormatter(true, shout)(NaN)).toBe('· · ·');
      expect(shout).not.toHaveBeenCalled();
    });
  });

  describe('formatSignedMatValue', () => {
    it('formats a positive value the same as the underlying formatter', () => {
      expect(formatSignedMatValue(toFraction, 1.25)).toBe('1 1/4"');
    });

    it('renders a negative value as a signed magnitude rather than blanking it (#342)', () => {
      // toFraction(-1.25) is '' — that fallback is right for a measurement
      // field, but reveal-mode overlap going negative (a gap) still needs a
      // real value on screen.
      expect(formatSignedMatValue(toFraction, -1.25)).toBe('-1 1/4"');
      expect(formatSignedMatValue(toFraction, -1.75)).toBe('-1 3/4"');
    });

    it('works with an injected metric formatter', () => {
      const cm = (inches: number) => `${(inches * 2.54).toFixed(1)}cm`;
      expect(formatSignedMatValue(cm, -1.25)).toBe('-3.2cm');
      expect(formatSignedMatValue(cm, 1.25)).toBe('3.2cm');
    });

    it('keeps the placeholder for an invalid value instead of adding a sign', () => {
      const fmt = makeMatFormatter(false);
      expect(formatSignedMatValue(fmt, -1.25)).toBe('· · ·');
    });

    it('leaves zero and NaN untouched', () => {
      expect(formatSignedMatValue(toFraction, 0)).toBe('0"');
      expect(formatSignedMatValue(toFraction, NaN)).toBe('');
    });
  });

  describe('bottomWeightFor', () => {
    it('scales the extra bottom weight with the total vertical border', () => {
      expect(bottomWeightFor(13)).toBe(1);
      expect(bottomWeightFor(12)).toBe(0.75);
      expect(bottomWeightFor(9)).toBe(0.75);
      expect(bottomWeightFor(8)).toBe(0.5);
      expect(bottomWeightFor(5)).toBe(0.5);
      expect(bottomWeightFor(4)).toBe(0.25);
      expect(bottomWeightFor(1)).toBe(0.25);
    });
  });

  describe('bestFitBorders', () => {
    it('centers and bottom-weights the artwork', () => {
      // 11×14 art at 1/4" reveal inside a 16×20 board.
      const fit = bestFitBorders(16, 20, 11, 14, 0.25, true);
      expect(fit).toEqual({
        top: 3,
        bottom: 3.5,
        left: 2.75,
        right: 2.75,
      });
    });

    it('splits evenly when bottom-weight is off', () => {
      const fit = bestFitBorders(16, 20, 11, 14, 0.25, false);
      expect(fit).toEqual({
        top: 3.25,
        bottom: 3.25,
        left: 2.75,
        right: 2.75,
      });
    });

    it('returns null when the artwork plus reveal cannot fit', () => {
      expect(bestFitBorders(10, 12, 11, 14, 0, true)).toBeNull();
      expect(bestFitBorders(16, 20, 0.3, 0.3, 0.25, true)).toBeNull();
    });
  });
});

describe('bestFitBorders with a snap step (issue #341)', () => {
  it('splits an off-grid half with floor/ceil so the total is exact', () => {
    // 16 - 7 9/16 = 8 7/16 total; its halves are off the 1/16 grid.
    const fit = bestFitBorders(16, 20, 8 + 1 / 16, 10, 0.25, false, 1 / 16);
    expect(fit?.left).toBeCloseTo(4 + 3 / 16, 12);
    expect(fit?.right).toBeCloseTo(4 + 4 / 16, 12);
  });

  it('keeps totals within half a step of exact for odd sizes', () => {
    const step = 1 / 16;
    for (let i = 0; i < 200; i++) {
      const aw = 4 + i * 0.0371;
      const ah = 6 + i * 0.0213;
      const fit = bestFitBorders(16, 20, aw, ah, 0.2, i % 2 === 0, step);
      if (!fit) continue;
      expect(Math.abs(fit.left + fit.right - (16 - (aw - 0.4)))).toBeLessThan(
        step / 2 + 1e-9
      );
      expect(Math.abs(fit.top + fit.bottom - (20 - (ah - 0.4)))).toBeLessThan(
        step / 2 + 1e-9
      );
      expect(fit.bottom).toBeGreaterThanOrEqual(fit.top);
      expect(fit.right).toBeGreaterThanOrEqual(fit.left);
    }
  });
});

describe('negative measurements', () => {
  it.each(['-0.25', '-0,25', '-.25', '-1/4', '-1 1/4', '-¼', '-0.25"'])(
    'refuses %s however it is written',
    (text) => {
      expect(parseMatInput(text)).toBeNaN();
      const layout = calculateMatLayout({
        ...MAT_CALCULATOR_DEFAULTS,
        reveal: text,
      });
      expect(layout.revealValid).toBe(false);
      expect(layout.valid).toBe(false);
    }
  );
});
