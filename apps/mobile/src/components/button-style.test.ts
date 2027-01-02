import { describe, expect, it } from 'vitest';
import {
  buttonAccessibilityState,
  buttonClassName,
  buttonLabelClassName,
  type ButtonVariant,
} from './button-style';

const VARIANTS: ButtonVariant[] = [
  'commit',
  'secondary',
  'plain',
  'tinted',
  'destructive',
];

describe('buttonClassName', () => {
  it.each(VARIANTS)('%s is at least 44pt tall', (variant) => {
    expect(buttonClassName(variant, false).split(' ')).toContain('min-h-touch');
  });

  it.each(VARIANTS)(
    '%s dims when disabled and only presses when enabled',
    (variant) => {
      expect(buttonClassName(variant, true)).toContain('opacity-40');
      expect(buttonClassName(variant, true)).not.toContain('active:');
      expect(buttonClassName(variant, false)).toContain('active:opacity-70');
    }
  );

  it('fills secondary and destructive with the flat surface, never a raw white', () => {
    for (const variant of ['secondary', 'destructive'] as const) {
      expect(buttonClassName(variant, false)).toContain(
        'border-hw border-line bg-surface'
      );
    }
    for (const variant of ['commit', 'plain', 'tinted'] as const) {
      expect(buttonClassName(variant, false)).not.toContain('bg-');
    }
    for (const variant of VARIANTS) {
      expect(buttonClassName(variant, false)).not.toMatch(/bg-white|bg-rose/);
    }
  });

  it('appends layout classes', () => {
    expect(buttonClassName('secondary', false, 'flex-1')).toMatch(/ flex-1$/);
  });
});

describe('buttonLabelClassName', () => {
  it('colours destructive rose and secondary white; the others come from a style', () => {
    expect(buttonLabelClassName('destructive')).toContain('text-danger');
    expect(buttonLabelClassName('secondary')).toContain('text-white');
    expect(buttonLabelClassName('commit')).not.toMatch(/text-(white|rose)/);
    expect(buttonLabelClassName('plain')).not.toMatch(/text-(white|rose)/);
    expect(buttonLabelClassName('tinted')).not.toMatch(/text-(white|rose)/);
  });
});

describe('icon labels', () => {
  it.each(VARIANTS)(
    '%s label shrinks beside an icon so it can wrap',
    (variant) => {
      expect(buttonLabelClassName(variant, true).split(' ')).toContain(
        'shrink'
      );
      expect(buttonLabelClassName(variant).split(' ')).not.toContain('shrink');
    }
  );
});

describe('buttonAccessibilityState', () => {
  it('is absent until the caller sets disabled or expanded', () => {
    expect(buttonAccessibilityState(undefined, undefined)).toBeUndefined();
    expect(buttonAccessibilityState(false, undefined)).toEqual({
      disabled: false,
      expanded: undefined,
    });
    expect(buttonAccessibilityState(undefined, true)).toEqual({
      disabled: undefined,
      expanded: true,
    });
  });
});
