import { describe, expect, it } from 'vitest';
import * as ios from './glow-ellipse';
import * as android from './glow-ellipse.android';

/** The glow's opacity at a point, both in percent of the view. */
function opacityAt(
  { GLOW_ELLIPSE: ellipse, GLOW_END: end }: typeof ios,
  x: number,
  y: number
): number {
  const distance = Math.hypot(
    (x - 50) / ellipse.radiusX,
    (y - ellipse.centerY) / ellipse.radiusY
  );
  return ellipse.opacity * Math.max(0, 1 - distance / (end / 100));
}

describe('the backdrop glow on Android', () => {
  it('has a centre React Native accepts there: never negative', () => {
    expect(android.GLOW_ELLIPSE.centerY).toBeGreaterThanOrEqual(0);
  });

  it('looks like the iOS glow all over the screen', () => {
    for (let x = 0; x <= 100; x += 5) {
      for (let y = 0; y <= 100; y += 5) {
        // 0.008 is 2 of the 255 steps of a channel.
        expect(
          Math.abs(opacityAt(android, x, y) - opacityAt(ios, x, y))
        ).toBeLessThan(0.008);
      }
    }
  });
});
