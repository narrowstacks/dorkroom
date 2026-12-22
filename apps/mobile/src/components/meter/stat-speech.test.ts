import { describe, expect, it } from 'vitest';
import { spokenStat } from './stat-speech';

describe('spokenStat', () => {
  it('says a solved value is calculated and how far off the dial is', () => {
    expect(
      spokenStat({ displayLabel: '1/250', calculated: true, stopError: 0.42 })
    ).toBe('1/250, calculated, 0.4 stops over');
    expect(
      spokenStat({ displayLabel: 'ƒ/8', calculated: true, stopError: -0.3 })
    ).toBe('f/8, calculated, 0.3 stops under');
  });

  it('leaves out an error that rounds to nothing', () => {
    expect(
      spokenStat({ displayLabel: 'ƒ/8', calculated: true, stopError: 0.04 })
    ).toBe('f/8, calculated');
  });

  it('says why a locked ISO cannot be changed', () => {
    expect(
      spokenStat({ displayLabel: '400', calculated: false, disabled: true })
    ).toBe("400, locked to the roll's EI");
  });

  it('does not read a dash when there is no reading', () => {
    expect(spokenStat({ displayLabel: '—', calculated: true })).toBe(
      'No reading'
    );
  });
});
