import type { GlowEllipse } from './glow-ellipse';

export type { GlowEllipse } from './glow-ellipse';

/** See `glow-ellipse.ts`. */
export const GLOW_END = 55;

/**
 * The part of the iOS glow that shows, drawn from a centre on the top edge.
 * React Native's Android gradient rejects a negative position and uses the
 * middle of the view instead, which put the glow mid-screen. The radii and the
 * opacity are the closest fit to the iOS ellipse below that edge; a test
 * compares the two.
 */
export const GLOW_ELLIPSE: GlowEllipse = {
  radiusX: 76,
  radiusY: 53,
  centerY: 0,
  opacity: 0.095,
};
