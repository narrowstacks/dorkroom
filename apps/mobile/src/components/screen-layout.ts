import type { ReactNode } from 'react';
import type { ScrollViewProps } from 'react-native';

export interface ScreenProps {
  children: ReactNode;
  /**
   * Pinned above the scroll view: it never scrolls and stays put when the
   * keyboard rises. Used by the answer-first calculators for their readout.
   */
  header?: ReactNode;
  /** Passed to the scroll view; Home reads its offset from it. */
  onScroll?: ScrollViewProps['onScroll'];
  /**
   * Room at the bottom of the scroll view for something pinned over it
   * (Home's favorites row), as a bottom `contentInset` and indicator inset on
   * top of the automatic ones. React Native's keyboard handler takes the
   * larger of the keyboard and this, and restores this on hide, so it must
   * not change while the keyboard is up (a prop change overwrites the
   * keyboard's inset). Unset or 0: no inset props at all.
   */
  contentBottomInset?: number;
}

/** Side padding of the scrolling content. */
export const SCREEN_PADDING = 16;

/** Space between the scrolling content's children. */
export const CONTENT_GAP = 16;

/** Breathing room under a navigation bar, and under the status bar at a tab root. */
export const BELOW_NAV_BAR = 12;
export const BELOW_STATUS_BAR = 8;
