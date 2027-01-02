import { type SharedValue, useAnimatedKeyboard } from 'react-native-reanimated';

/**
 * How much of this view's window the keyboard covers, as a shared value that
 * follows the keyboard frame by frame. Android reads react-native-keyboard-controller
 * instead (`.android.ts`): Reanimated's own hook does not see a `Modal`'s
 * window there, and it pads the whole app.
 */
export function useKeyboardHeightValue(): SharedValue<number> {
  return useAnimatedKeyboard().height;
}
