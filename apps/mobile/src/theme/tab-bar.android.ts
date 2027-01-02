import type { NativeTabs } from 'expo-router/unstable-native-tabs';
import type { ComponentProps } from 'react';
import { RED_LEVEL, redOf, SAFELIGHT } from '@/theme/safelight';

export type TabBarProps = Omit<ComponentProps<typeof NativeTabs>, 'children'>;

/** A step above the backdrop, so the bar reads as its own surface. */
export const TAB_BAR_COLOR = '#121214';

/** See `tab-bar.ts`. */
export const TAB_BAR_HOLDS_TIMER: boolean = false;

const UNSELECTED = '#a1a1aa';

/**
 * The Material navigation bar in the app's colours. Every colour is set:
 * Android fills in an unset one from the wallpaper. Each tab's own selected
 * hue is on its trigger, as on iOS.
 */
export function tabBarProps(safelightOn: boolean): TabBarProps {
  const ink = safelightOn ? SAFELIGHT.textTertiary : UNSELECTED;
  const selected = safelightOn ? SAFELIGHT.text : '#ffffff';
  return {
    backgroundColor: safelightOn ? SAFELIGHT.background : TAB_BAR_COLOR,
    // The selected tab is already told by its hue and icon; under safelight
    // the pill would be one more lit area.
    indicatorColor: safelightOn
      ? redOf(RED_LEVEL.wash)
      : 'rgba(255,255,255,0.12)',
    rippleColor: safelightOn
      ? redOf(RED_LEVEL.commitFill)
      : 'rgba(255,255,255,0.16)',
    labelVisibilityMode: 'labeled',
    iconColor: { default: ink, selected },
    labelStyle: {
      default: { color: ink },
      selected: { color: selected },
    },
  };
}
