import { convertDisplayToMl, parseDilution } from '@dorkroom/logic';
import { describe, expect, it } from 'vitest';
import { mixAmounts } from './mix-amounts';

const parsed = (dilution: string) => {
  const result = parseDilution(dilution);
  if (!result) throw new Error(`Cannot parse ${dilution}`);
  return result;
};

describe('mixAmounts', () => {
  it.each([
    ['1+100', '0.167 fl oz', '4.9 ml', '16.7 fl oz', '495 ml'],
    ['1+300', '0.056 fl oz', '1.7 ml', '16.8 fl oz', '498 ml'],
    ['1+1', '8.4 fl oz', '250 ml', '8.4 fl oz', '250 ml'],
  ])('mixes 16.9 fl oz at %s', (dilution, dev, devMl, water, waterMl) => {
    const totalMl = convertDisplayToMl(16.9, 'floz');
    expect(mixAmounts(totalMl, parsed(dilution), 'floz')).toEqual({
      developer: { amount: dev, inMl: devMl },
      water: { amount: water, inMl: waterMl },
    });
  });

  it.each([
    ['1+100', '5 ml', '495 ml'],
    ['1+300', '1.7 ml', '498 ml'],
    ['1+31', '15.6 ml', '484 ml'],
    ['1+1', '250 ml', '250 ml'],
  ])('mixes 500 ml at %s', (dilution, dev, water) => {
    expect(mixAmounts(500, parsed(dilution), 'ml')).toEqual({
      developer: { amount: dev, inMl: null },
      water: { amount: water, inMl: null },
    });
  });

  it('adds up to the total within the rounding of its larger amount', () => {
    for (const totalMl of [250, 290, 500, 1000]) {
      for (let water = 1; water <= 300; water++) {
        const dilution = parsed(`1+${water}`);
        const sum = (unit: 'ml' | 'floz') => {
          const mix = mixAmounts(totalMl, dilution, unit);
          return (
            Number.parseFloat(mix?.developer.amount ?? '') +
            Number.parseFloat(mix?.water.amount ?? '')
          );
        };
        expect(Math.abs(sum('ml') - totalMl)).toBeLessThanOrEqual(1);
        expect(
          Math.abs(convertDisplayToMl(sum('floz'), 'floz') - totalMl)
        ).toBeLessThanOrEqual(convertDisplayToMl(0.1, 'floz') + 1e-6);
      }
    }
  });

  it.each([0, -5, Number.NaN])(
    'has no amounts for a total of %s',
    (totalMl) => {
      expect(mixAmounts(totalMl, parsed('1+100'), 'floz')).toBeNull();
    }
  );
});
