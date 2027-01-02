import { loadAppleMaps } from '@/lib/frame-map-native';

/** Whether this build can draw a roll's map. Android always can: its map is a
 * drawing (`.android.ts`). */
export function hasRollMap(): boolean {
  return loadAppleMaps() !== null;
}

/** Whether the map follows safelight mode. Apple Maps draws at full
 * brightness, so it stays hidden until asked for. */
export const ROLL_MAP_DIMS: boolean = false;
