import type { ReactNode } from 'react';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useKeyboardHeightValue } from '@/hooks/use-keyboard-height-value';

/** See `keyboard-pad.tsx`. */
export function KeyboardPad({ children }: { children: ReactNode }) {
  const keyboardHeight = useKeyboardHeightValue();
  const style = useAnimatedStyle(() => ({
    flex: 1,
    paddingBottom: keyboardHeight.value,
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
