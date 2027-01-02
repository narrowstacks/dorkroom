import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import { type SharedValue, useDerivedValue } from 'react-native-reanimated';
import { useKeyboardOffset } from './use-keyboard-offset';

/** See `use-keyboard-height-value.ts`. The library's height is negative. */
export function useKeyboardHeightValue(): SharedValue<number> {
  const { height } = useReanimatedKeyboardAnimation();
  const offset = useKeyboardOffset();
  return useDerivedValue(() => Math.max(0, -height.value - offset), [offset]);
}
