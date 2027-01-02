import { createContext, useContext } from 'react';

/**
 * How far this subtree's bottom edge sits above the window's, in points. On
 * Android a tab's content ends above the tab bar (and the running timer's
 * bar), so a keyboard covers that much less of it; `TabFrame` provides the
 * number there and `ModalRoot`, a window of its own, resets it to 0. On iOS
 * the content runs under the bar, so it is always 0.
 */
export const KeyboardOffsetContext = createContext(0);

export function useKeyboardOffset(): number {
  return useContext(KeyboardOffsetContext);
}
