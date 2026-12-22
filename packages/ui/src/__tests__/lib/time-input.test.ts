import { describe, expect, it } from 'vitest';
import { parseTimeInput, timeInputText } from '../../lib/time-input';

describe('parseTimeInput', () => {
  it.each([
    ['7:30', 7.5],
    [' 12:05 ', 12 + 5 / 60],
    ['0:45', 0.75],
    ['7.5', 7.5],
    ['7', 7],
    ['.5', 0.5],
  ])('reads %s', (text, minutes) => {
    expect(parseTimeInput(text)).toBeCloseTo(minutes);
  });

  it.each(['', '7:60', '7:3', ':30', '1e6', 'abc', '-7', '7:30:10'])(
    'refuses "%s"',
    (text) => {
      expect(parseTimeInput(text)).toBeNull();
    }
  );
});

describe('timeInputText', () => {
  it('shows whole minutes plainly, the rest as a clock, and no time as blank', () => {
    expect(timeInputText(7)).toBe('7');
    expect(timeInputText(7.5)).toBe('7:30');
    expect(timeInputText(0)).toBe('');
  });
});
