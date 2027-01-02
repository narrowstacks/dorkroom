import { AppSymbol } from '@/components/app-symbol';
import { INK } from '@/theme/ink';
import { useDimInk } from '@/theme/use-phase-accent';

/** The trailing mark of a field that opens a list to choose from. */
export function PickerChevron() {
  return (
    <AppSymbol name="chevron.down" size={16} tintColor={useDimInk(INK.icon)} />
  );
}
