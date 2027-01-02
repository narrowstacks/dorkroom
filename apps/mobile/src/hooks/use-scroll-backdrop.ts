import type { ViewStyle } from 'react-native';
import { useBackdropStyle } from '@/components/gradient-background';

/**
 * The backdrop for a list inside `TabBarScrollView`. On iOS the list must be
 * the screen's root view, so it paints the backdrop itself. On Android the
 * frame around it does (`tab-bar-scroll-view.android.tsx`) and the list paints
 * nothing (`.android.ts`).
 */
export function useScrollBackdrop(): ViewStyle | undefined {
  return useBackdropStyle();
}
