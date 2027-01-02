// The JS face of the local Android module in ./android: a view that multiplies
// what is drawn under it by pure red. Used by `SafelightOverlay` below Android
// 10 only; from there on React Native's own `mixBlendMode` does it.
import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

export function loadMultiplyView(): ComponentType<ViewProps> {
  return requireNativeView<ViewProps>('DorkroomSafelight');
}
