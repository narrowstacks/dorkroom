import { SymbolView } from 'expo-symbols';
import type { AppSymbolProps } from './app-symbol-props';

/**
 * A symbol: the SF Symbol on iOS, its Material twin on Android
 * (`app-symbol.android.tsx`). Decorative: the control around it carries the
 * label. Use this, never `SymbolView`, which draws nothing on Android for a
 * plain SF name.
 */
export function AppSymbol({ name, size, tintColor }: AppSymbolProps) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={tintColor}
      accessibilityElementsHidden
    />
  );
}
