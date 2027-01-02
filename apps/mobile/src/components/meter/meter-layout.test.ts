import { describe, expect, it } from 'vitest';
import { shutterClearance, stacksReadout } from './meter-layout';

describe('shutterClearance', () => {
  it('is 160 at the ordinary sizes', () => {
    expect(shutterClearance(0.8)).toBe(160);
    expect(shutterClearance(1)).toBe(160);
    expect(shutterClearance(1.2)).toBe(160);
  });

  it('grows with the text, then with the second row of stats', () => {
    expect(shutterClearance(1.35)).toBeGreaterThan(160);
    expect(shutterClearance(1.5)).toBeGreaterThan(shutterClearance(1.35) + 78);
  });

  it('stops where the text does', () => {
    expect(shutterClearance(3.1)).toBe(shutterClearance(1.6));
  });
});

describe('stacksReadout', () => {
  it('keeps one row until the accessibility sizes', () => {
    expect(stacksReadout(1.35)).toBe(false);
    expect(stacksReadout(2)).toBe(true);
  });
});
