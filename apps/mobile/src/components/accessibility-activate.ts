import type { AccessibilityProps } from 'react-native';

/**
 * What a double tap does on a view that is a button to a screen reader but is
 * moved by gestures, not presses. VoiceOver reports it as a tap; TalkBack
 * needs a declared `activate` action (`.android.ts`).
 */
export function activateProps(onActivate: () => void): AccessibilityProps {
  return { onAccessibilityTap: onActivate };
}
