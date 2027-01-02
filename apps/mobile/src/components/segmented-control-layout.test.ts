import { describe, expect, it } from 'vitest';
import { stacksSegments } from './segmented-control-layout';

const PHONE = 402;
const LARGEST = 3.12;
const UNITS = ['Imperial (in)', 'Metric (cm)'];

describe('stacksSegments', () => {
  it('keeps segments side by side at the default size', () => {
    expect(stacksSegments(UNITS, PHONE, 1)).toBe(false);
    expect(
      stacksSegments(['Loaded', 'Shot', 'Developed', 'Archived'], 320, 1)
    ).toBe(false);
  });

  it('stacks once a word would break', () => {
    expect(stacksSegments(UNITS, PHONE, LARGEST)).toBe(true);
    expect(stacksSegments(['Inches', 'Centimeters'], PHONE, 2.4)).toBe(true);
  });

  it('keeps short labels side by side at the largest size', () => {
    expect(stacksSegments(['⅓', '½', '1'], PHONE, LARGEST)).toBe(false);
    expect(stacksSegments(['ml', 'fl oz'], PHONE, LARGEST)).toBe(false);
  });
});
