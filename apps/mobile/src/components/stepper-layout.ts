import { TOUCH_TARGET } from '@/theme/touch-target';

/** Padding, borders and the gaps beside the value inside one `Stepper`. */
const STEPPER_CHROME = 32;
/** Two digits at the default text size. */
const VALUE_WIDTH = 22;

/**
 * Whether steppers side by side would squeeze their value to nothing: each one
 * needs two full touch targets and its number between them. `inset` is what the
 * screen and card take off the window's width, `gap` what lies between columns.
 */
export function stacksSteppers({
  count,
  windowWidth,
  fontScale,
  inset,
  gap,
}: {
  count: number;
  windowWidth: number;
  fontScale: number;
  inset: number;
  gap: number;
}): boolean {
  const column = (windowWidth - inset - gap * (count - 1)) / count;
  return column < 2 * TOUCH_TARGET + STEPPER_CHROME + VALUE_WIDTH * fontScale;
}
