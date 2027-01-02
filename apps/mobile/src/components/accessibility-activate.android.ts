import type { AccessibilityProps } from 'react-native';

const ACTIVATE = [{ name: 'activate' }] as const;

/** See `accessibility-activate.ts`. */
export function activateProps(onActivate: () => void): AccessibilityProps {
  return {
    accessibilityActions: ACTIVATE,
    onAccessibilityAction: (event) => {
      if (event.nativeEvent.actionName === 'activate') onActivate();
    },
  };
}
