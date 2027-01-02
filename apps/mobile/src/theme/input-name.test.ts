import { describe, expect, it } from 'vitest';
import { inputName, unlabelledInputName } from './input-name';

describe('a text field’s spoken name', () => {
  it('is a label on iOS', () => {
    expect(inputName('id', 'Model', 'ios')).toEqual({
      accessibilityLabel: 'Model',
    });
    expect(unlabelledInputName('Search', 'ios')).toEqual({
      accessibilityLabel: 'Search',
    });
  });

  it('never replaces the typed text on Android', () => {
    expect(inputName('id', 'Model', 'android')).toEqual({
      accessibilityLabelledBy: 'id',
    });
    expect(unlabelledInputName('Search', 'android')).not.toHaveProperty(
      'accessibilityLabel'
    );
  });
});
