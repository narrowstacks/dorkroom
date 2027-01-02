import type { NativeTabs } from 'expo-router/unstable-native-tabs';
import type { ComponentProps } from 'react';
import { SAFELIGHT } from '@/theme/safelight';

export type TabBarProps = Omit<ComponentProps<typeof NativeTabs>, 'children'>;

/** The bar's own colour where the app paints it (Android). */
export const TAB_BAR_COLOR = '#121214';

/** Whether the tab bar shows the running timer itself, as its accessory. On
 * Android it cannot, and `TabFrame` shows the timer above the bar. */
export const TAB_BAR_HOLDS_TIMER: boolean = true;

/**
 * The tab bar's look. iOS draws its own glass, so only safelight mode sets
 * anything: a black bar with red labels and icons. The multiply overlay tints
 * the glass regardless; this keeps it as dark as it goes.
 */
export function tabBarProps(safelightOn: boolean): TabBarProps {
  if (!safelightOn) return {};
  return {
    backgroundColor: SAFELIGHT.background,
    blurEffect: 'none',
    tintColor: SAFELIGHT.text,
    iconColor: {
      default: SAFELIGHT.textTertiary,
      selected: SAFELIGHT.text,
    },
    labelStyle: {
      default: { color: SAFELIGHT.textTertiary },
      selected: { color: SAFELIGHT.text },
    },
  };
}
