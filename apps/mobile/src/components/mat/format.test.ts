import { formatMatValue, makeMatFormatter } from '@dorkroom/logic';
import { describe, expect, it } from 'vitest';
import {
  buildMatWarnings,
  buildMobileMatDimensionRows,
  formatSignedMatFraction,
} from './format';

describe('buildMatWarnings', () => {
  const base = {
    valid: true,
    revealValid: true,
    hasRevealMismatch: false,
    fmt: (value: number) => `${value}"`,
    revVal: 0.25,
    overlapLeft: 0.5,
    overlapTop: 0.75,
  };

  it('returns no warnings for a valid matching layout', () => {
    expect(buildMatWarnings(base, 'imperial')).toEqual([]);
  });

  it('includes invalid and reveal mismatch warnings independently', () => {
    expect(
      buildMatWarnings(
        { ...base, valid: false, hasRevealMismatch: true },
        'imperial'
      )
    ).toEqual([
      'Check inputs. The outer mat must be positive and the borders must leave a window larger than zero on both axes.',
      'Window does not match a 0.25" reveal. Actual overlap: 0.5" L/R · 0.75" T/B.',
    ]);
  });

  it('points at the reveal when only the reveal does not parse', () => {
    expect(
      buildMatWarnings(
        { ...base, valid: false, revealValid: false },
        'imperial'
      )
    ).toEqual([
      'Check the reveal. Enter a measurement such as 1/8 or 0.125, or leave it empty for no reveal.',
    ]);
  });

  it('preserves negative overlap values when the formatter only supports magnitudes', () => {
    expect(
      buildMatWarnings(
        {
          ...base,
          hasRevealMismatch: true,
          fmt: (value: number) => (value < 0 ? '' : `${value}"`),
          overlapLeft: -0.75,
          overlapTop: -1.75,
        },
        'imperial'
      )
    ).toEqual([
      'Window does not match a 0.25" reveal. Actual overlap: -0.75" L/R · -1.75" T/B.',
    ]);
  });
});

describe('buildMatWarnings in metric', () => {
  const fmt = (value: number) => formatMatValue(value, 'metric');

  it('gives centimeters, and an example that reads as centimeters', () => {
    const calc = {
      valid: true,
      revealValid: true,
      hasRevealMismatch: true,
      fmt,
      revVal: 0.25,
      overlapLeft: 1,
      overlapTop: -1,
    };
    expect(buildMatWarnings(calc, 'metric')).toEqual([
      'Window does not match a 0.6cm reveal. Actual overlap: 2.5cm L/R · -2.5cm T/B.',
    ]);
    expect(
      buildMatWarnings(
        {
          ...calc,
          valid: false,
          revealValid: false,
          hasRevealMismatch: false,
        },
        'metric'
      )
    ).toEqual([
      'Check the reveal. Enter a measurement such as 0.3, or leave it empty for no reveal.',
    ]);
  });
});

describe('buildMobileMatDimensionRows', () => {
  it('replaces only the Actual reveal value with signed fractions', () => {
    const rows: [string, string, string][] = [
      ['Outer mat', '18" × 24"', 'matches frame rabbet'],
      ['Actual reveal', ' L/R ·  T/B', 'mat coverage onto the artwork edge'],
      ['Borders', '3" top', 'distance from outer edge to window edge'],
    ];
    const magnitudeOnly = makeMatFormatter(true);

    expect(
      buildMobileMatDimensionRows(rows, magnitudeOnly, -0.75, -1.75)
    ).toEqual([
      ['Outer mat', '18" × 24"', 'matches frame rabbet'],
      [
        'Actual reveal',
        '-3/4" L/R · -1 3/4" T/B',
        'mat coverage onto the artwork edge',
      ],
      ['Borders', '3" top', 'distance from outer edge to window edge'],
    ]);
  });
});

describe('formatSignedMatFraction', () => {
  it('does not prefix the invalid placeholder with a minus sign', () => {
    expect(formatSignedMatFraction(makeMatFormatter(false), -0.75)).toBe(
      '· · ·'
    );
  });
});
