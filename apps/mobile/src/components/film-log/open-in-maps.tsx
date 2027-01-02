import type { LocatedFrame } from '@/lib/frame-map-items';

/** Hands a frame's place to the phone's maps app, on Android, whose roll map
 * is a drawing (`.android.tsx`). On iOS the frame is already on a map. */
export function OpenInMaps(_props: { frame: LocatedFrame }) {
  return null;
}
