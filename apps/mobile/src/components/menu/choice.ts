import type { AppSymbolName } from '@/theme/symbols';

/** One answer in a choice menu. iOS's action sheet shows no symbol. */
export interface Choice {
  label: string;
  symbol: AppSymbolName;
  onPress: () => void;
}
