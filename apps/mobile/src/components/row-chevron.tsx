import { ChevronRight } from 'lucide-react-native';
import { INK } from '@/theme/ink';
import { useDimInk } from '@/theme/use-phase-accent';

/** The trailing mark of a row that goes somewhere. */
export function RowChevron({ size = 18 }: { size?: number }) {
  return <ChevronRight size={size} color={useDimInk(INK.chevron)} />;
}
