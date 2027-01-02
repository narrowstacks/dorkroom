import { MAT_CALCULATOR_DEFAULTS, parseMatInput } from '@dorkroom/logic';
import { describe, expect, it } from 'vitest';
import { matFieldText, typeMatField } from './mat-field-text';

describe('matFieldText', () => {
  it('shows stored inches in the unit, leaving fractions alone in inches', () => {
    expect(matFieldText(null, '3 1/2', 'imperial')).toBe('3 1/2');
    expect(matFieldText(null, '10', 'metric')).toBe('25.4');
    expect(matFieldText(null, '', 'metric')).toBe('');
  });

  it('keeps every keystroke of a metric entry as typed', () => {
    for (const text of ['3', '30', '30.', '30.5', '30,5', '30.50', '']) {
      const draft = typeMatField(text, 'metric');
      expect(matFieldText(draft, draft.value, 'metric')).toBe(text);
    }
  });

  it('stores a 30 cm entry as the same length in inches', () => {
    const { value } = typeMatField('30', 'metric');
    expect(parseMatInput(value) * 2.54).toBeCloseTo(30, 2);
    expect(matFieldText(null, value, 'metric')).toBe('30');
  });

  it('follows a value changed elsewhere and a change of unit', () => {
    const draft = typeMatField('30', 'metric');
    expect(matFieldText(draft, MAT_CALCULATOR_DEFAULTS.outerW, 'metric')).toBe(
      matFieldText(null, MAT_CALCULATOR_DEFAULTS.outerW, 'metric')
    );
    expect(matFieldText(draft, draft.value, 'imperial')).toBe(draft.value);
  });
});
