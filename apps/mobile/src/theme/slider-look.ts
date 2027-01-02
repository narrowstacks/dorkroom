import type { SliderProps } from '@react-native-community/slider';

export type SliderLook = Pick<
  SliderProps,
  'maximumTrackTintColor' | 'thumbTintColor' | 'thumbSize'
>;

/** What the slider draws, apart from the filled track's hue. */
export const SLIDER_LOOK: SliderLook = {
  maximumTrackTintColor: 'rgba(255,255,255,0.2)',
  thumbTintColor: '#f5f5f4',
};

/** Empty space the native slider keeps at each end of its track. */
export const SLIDER_SIDE_INSET: number = 0;
