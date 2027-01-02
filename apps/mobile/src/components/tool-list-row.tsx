import { Pressable, Text } from 'react-native';
import { AppSymbol } from '@/components/app-symbol';
import { RowChevron } from '@/components/row-chevron';
import { toolListRowLabel } from '@/lib/tool-list-row-label';
import { INK } from '@/theme/ink';
import { useDimInk } from '@/theme/use-phase-accent';

/** What tapping the row does: open a screen, open a web page, or act in place. */
type RowTarget = 'screen' | 'browser' | 'action';

/** The mark at the row's end; the label says the same in words. */
function RowMark({ target }: { target: RowTarget }) {
  const ink = useDimInk(INK.icon);
  if (target === 'action') return null;
  if (target === 'screen') return <RowChevron />;
  return <AppSymbol name="arrow.up.right.square" size={18} tintColor={ink} />;
}

/** A settings row: a label, and a mark for where a tap goes. */
export function ToolListRow({
  label,
  onPress,
  target = 'screen',
}: {
  label: string;
  onPress: () => void;
  /** `browser` makes the row a link, read as "<label>, opens in the browser". */
  target?: RowTarget;
}) {
  const external = target === 'browser';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={external ? 'link' : 'button'}
      accessibilityLabel={toolListRowLabel(label, external)}
      className="min-h-touch flex-row items-center justify-between gap-3 px-4 py-3 active:opacity-60"
    >
      <Text className="shrink text-base text-white">{label}</Text>
      <RowMark target={target} />
    </Pressable>
  );
}
