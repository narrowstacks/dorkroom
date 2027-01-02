import Slider, { type SliderProps } from '@react-native-community/slider';
import { SLIDER_LOOK, SLIDER_SIDE_INSET } from '@/theme/slider-look';
import { TOUCH_TARGET } from '@/theme/touch-target';

type AppSliderProps = Omit<
  SliderProps,
  'style' | 'maximumTrackTintColor' | 'thumbTintColor' | 'thumbSize'
> & {
  /** Take the room left in a row. */
  grow?: boolean;
};

/** The app's slider: a touch target tall, its track as wide as its place. */
export function AppSlider({ grow = false, ...props }: AppSliderProps) {
  return (
    <Slider
      {...props}
      {...SLIDER_LOOK}
      style={{
        flex: grow ? 1 : undefined,
        height: TOUCH_TARGET,
        marginHorizontal: -SLIDER_SIDE_INSET,
      }}
    />
  );
}
