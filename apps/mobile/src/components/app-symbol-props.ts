import type { ColorValue } from 'react-native';
import type { AppSymbolName } from '@/theme/symbols';

export interface AppSymbolProps {
  /** An SF Symbols name with a Material twin (`theme/symbols.ts`). */
  name: AppSymbolName;
  size: number;
  tintColor: ColorValue;
}
