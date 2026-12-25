import { describe, expect, it } from 'vitest';
import {
  getCombinationDilution,
  getKnownCombinationDilution,
  getNamedDilution,
} from '../../utils/combination-dilution';
import { isStockDilution, parseDilution } from '../../utils/dilution-parser';

describe('getKnownCombinationDilution', () => {
  const developer = { dilutions: [{ id: '2', name: 'B', dilution: '1+4' }] };

  it('reads a dilution through its developer', () => {
    expect(
      getKnownCombinationDilution(
        { customDilution: null, dilutionId: '2' },
        developer
      )
    ).toBe('1+4');
  });

  it('does not call a dilution Stock when its developer is gone', () => {
    expect(
      getKnownCombinationDilution(
        { customDilution: null, dilutionId: '2' },
        undefined
      )
    ).toBeNull();
  });

  it('does not call a dilution Stock when its developer no longer lists it', () => {
    expect(
      getKnownCombinationDilution(
        { customDilution: null, dilutionId: '999' },
        developer
      )
    ).toBeNull();
  });

  it('keeps a typed dilution without a developer', () => {
    expect(
      getKnownCombinationDilution(
        { customDilution: ' 1+9 ', dilutionId: '2' },
        undefined
      )
    ).toBe('1+9');
  });

  it('keeps a recipe with no dilution at all as Stock', () => {
    expect(
      getKnownCombinationDilution(
        { customDilution: null, dilutionId: null },
        undefined
      )
    ).toBe('Stock');
  });
});

describe('a listed dilution with no ratio', () => {
  const read = (name: string, dilution = '') => {
    const recipe = { customDilution: null, dilutionId: '1' };
    const developer = { dilutions: [{ id: '1', name, dilution }] };
    return {
      known: getKnownCombinationDilution(recipe, developer),
      label: getCombinationDilution(recipe, developer),
      named: getNamedDilution(recipe, developer),
    };
  };

  it.each(['B', 'Dilution B', 'Working solution', 'Replenished stock'])(
    'reads "%s" as its name, with nothing to mix from',
    (name) => {
      for (const ratio of ['', '   ']) {
        const { known, label, named } = read(` ${name} `, ratio);
        expect(known).toBe(name);
        expect(label).toBe(name);
        expect(isStockDilution(label)).toBe(false);
        expect(parseDilution(label)).toBeNull();
        // It is already the label, so it is not said again beside it.
        expect(named).toBeNull();
      }
    }
  );

  it('is Stock when that is its name', () => {
    expect(read('Stock').known).toBe('Stock');
  });

  it('is mixed by its name when the name is the ratio', () => {
    expect(read('1+31').known).toBe('1+31');
  });

  it('is not known when it has no name either', () => {
    expect(read(' ', ' ').known).toBeNull();
  });
});

describe('getNamedDilution', () => {
  const developer = {
    dilutions: [
      { id: '1', name: 'Dilution B', dilution: '1:31' },
      { id: '2', name: '1+4', dilution: '1+4' },
    ],
  };

  it.each([
    [
      'a letter dilution',
      { customDilution: null, dilutionId: '1' },
      'Dilution B',
    ],
    ['one named by its ratio', { customDilution: null, dilutionId: '2' }, null],
    ['a typed one', { customDilution: '1+9', dilutionId: '1' }, null],
    ['none', { customDilution: null, dilutionId: null }, null],
  ])('reads %s', (_name, combination, expected) => {
    expect(getNamedDilution(combination, developer)).toBe(expected);
  });
});
