import { METER_MAX_FONT_SCALE } from '@/components/meter/over-video';
import { isLargeTextScale } from '@/lib/dynamic-type';

/** What the shutter clears at the ordinary text sizes. */
const MIN_CLEARANCE = 160;
const GAP = 8;

/**
 * Whether the readout's four stats go two by two. In one row their width, not
 * their text size, limits the numbers, so larger text would not get larger.
 */
export function stacksReadout(fontScale: number): boolean {
  return isLargeTextScale(fontScale);
}

/**
 * How far the shutter button sits above the readout panel's bottom: the panel
 * at its tallest for this text size, with the line under the values showing.
 * The numbers are `MeterReadout`'s own line heights, gaps and padding.
 */
export function shutterClearance(fontScale: number): number {
  const scale = Math.min(Math.max(fontScale, 1), METER_MAX_FONT_SCALE);
  const cell = Math.max(78, 14 * scale + 3 + 32 * scale + 3 + 15 * scale);
  const stats = stacksReadout(fontScale) ? 2 * cell + GAP : cell;
  const priority = 14 * scale + GAP;
  const note = 16 * scale + GAP;
  const padding = 24;
  return Math.max(
    MIN_CLEARANCE,
    Math.ceil(priority + stats + note + padding + 4)
  );
}
