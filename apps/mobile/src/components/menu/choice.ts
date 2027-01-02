import type { ReactNode } from 'react';
import type { AppSymbolName } from '@/theme/symbols';

/** One answer in a choice menu. iOS's action sheet shows no symbol. */
export interface Choice {
  label: string;
  symbol: AppSymbolName;
  onPress: () => void;
}

/** What `useChoiceMenu` hands a screen. */
export interface ChoiceMenu {
  /** Render this somewhere in the screen. */
  menu: ReactNode;
  present: () => void;
}
