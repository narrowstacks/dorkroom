import type { Href } from 'expo-router';
import type { FrameRowText } from '@/lib/frame-row-text';

export interface FrameRowProps {
  text: FrameRowText;
  /** The frame's photo file, for the thumbnail; none, no thumbnail. */
  photoFileName: string | undefined;
  /** The frame's own page (the shot form): a tap, and Edit frame. */
  href: Href;
  /** Position in the group, for the rounded ends and the separator. */
  index: number;
  count: number;
  /** View photo; only offered when the frame has one. */
  onViewPhoto: () => void;
  /** Show roll map (the whole roll's map); only offered when the frame has a
   * location. */
  onShowOnMap: () => void;
}
