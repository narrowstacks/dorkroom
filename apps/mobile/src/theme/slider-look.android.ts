import type { SliderLook } from './slider-look';

export type { SliderLook } from './slider-look';

/**
 * See `slider-look.ts`. Android's track is already a faint drawable and the
 * tint only multiplies into it, so a faint tint all but hid the unfilled part:
 * the tint is solid here and the drawable makes it faint. Its own thumb is
 * 12dp; this is Material's 20.
 */
export const SLIDER_LOOK: SliderLook = {
  maximumTrackTintColor: '#ffffff',
  thumbTintColor: '#f5f5f4',
  thumbSize: 20,
};

/** Android's `SeekBar` pads its track by this much, which set it in from the
 * label and value above it. */
export const SLIDER_SIDE_INSET: number = 16;
