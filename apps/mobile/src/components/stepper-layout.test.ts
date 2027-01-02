import { describe, expect, it } from 'vitest';
import { stacksSteppers } from './stepper-layout';

const card = { inset: 56, gap: 11 };

describe('stacksSteppers', () => {
  it('keeps two side by side on an ordinary phone', () => {
    expect(
      stacksSteppers({ count: 2, windowWidth: 390, fontScale: 1, ...card })
    ).toBe(false);
  });

  it('stacks two once the number has no room', () => {
    expect(
      stacksSteppers({ count: 2, windowWidth: 320, fontScale: 1, ...card })
    ).toBe(true);
    expect(
      stacksSteppers({ count: 2, windowWidth: 390, fontScale: 3.1, ...card })
    ).toBe(true);
  });

  it('stacks three on any phone, and not on a tablet', () => {
    expect(
      stacksSteppers({ count: 3, windowWidth: 430, fontScale: 1, ...card })
    ).toBe(true);
    expect(
      stacksSteppers({ count: 3, windowWidth: 820, fontScale: 1, ...card })
    ).toBe(false);
  });
});
