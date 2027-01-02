import { describe, expect, it } from 'vitest';
import { workingPixelLimit } from './photo-memory';

const GIB = 1024 ** 3;
const MP_48 = 8064 * 6048;
const MP_50 = 8160 * 6144;

describe('workingPixelLimit', () => {
  it('keeps a 48 MP photo from being decoded whole on a 4 GB phone', () => {
    for (const reported of [3.5, 3.8, 4]) {
      const limit = workingPixelLimit(reported * GIB);
      expect(MP_48).toBeGreaterThan(limit);
      // Decoded, uploaded and exported, with the tiles: under 0.5 GB.
      expect(limit * 4 * 3 + 200e6).toBeLessThan(0.5 * GIB);
    }
  });

  it('keeps 12 and 24 MP photos whole on every phone', () => {
    expect(workingPixelLimit(2 * GIB)).toBeGreaterThanOrEqual(6000 * 4000);
  });

  it('keeps 48 and 50 MP photos whole from 6 GB up', () => {
    for (const reported of [5.4, 7.4, 11.2]) {
      const limit = workingPixelLimit(reported * GIB);
      expect(limit).toBeGreaterThanOrEqual(MP_48);
      expect(limit).toBeGreaterThanOrEqual(MP_50);
    }
  });

  it('takes an unknown amount as little', () => {
    expect(workingPixelLimit(Number.NaN)).toBe(workingPixelLimit(4 * GIB));
  });
});
