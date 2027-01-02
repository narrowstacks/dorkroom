import type { Ref } from 'react';
import type { FramePoint, LocatedFrame } from '@/lib/frame-map-items';

export interface FrameMapHandle {
  /** Clears the map's own selection, where it keeps one. */
  clearSelection: () => void;
}

export interface FrameMapProps {
  frames: readonly LocatedFrame[];
  points: readonly FramePoint[];
  selectedId: string | null;
  height: number;
  tint: string;
  onSelect: (pointId: string) => void;
  ref: Ref<FrameMapHandle>;
}
