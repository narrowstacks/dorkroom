import { router } from 'expo-router';
import { HeaderMenu } from '@/components/menu/header-menu';
import type { MenuItem } from '@/components/menu/menu-sheet';
import { shareRollAsCsv, shareRollAsGpx } from '@/lib/film-log-share';
import type { RollHeaderItemsProps } from './header-items-props';
import { addFramePath, editRollPath, rollMapPath } from './roll-paths';

/** See `roll-header-items.tsx`: the same actions, in Android's app bar. */
export function RollHeaderItems({
  rollId,
  hasFrames,
  located,
  onDelete,
}: RollHeaderItemsProps) {
  const page: MenuItem[] = [
    {
      label: 'Edit roll',
      symbol: 'pencil',
      onPress: () => router.push(editRollPath(rollId)),
    },
  ];
  if (located) {
    page.push({
      label: 'Show map',
      symbol: 'map',
      onPress: () => router.push(rollMapPath(rollId)),
    });
  }
  return (
    <HeaderMenu
      title="Roll"
      primary={{
        symbol: 'plus',
        label: 'Add frame',
        onPress: () => router.push(addFramePath(rollId)),
      }}
      groups={[
        page,
        [
          {
            label: 'Export CSV',
            symbol: 'tablecells',
            disabled: !hasFrames,
            reason: hasFrames ? undefined : 'Log a frame to export.',
            onPress: () => void shareRollAsCsv(rollId),
          },
          {
            label: 'Export GPX',
            symbol: 'mappin',
            disabled: !located,
            reason: located
              ? undefined
              : 'Add a location to a frame to export GPX.',
            onPress: () => void shareRollAsGpx(rollId),
          },
        ],
        [
          {
            label: 'Delete roll',
            symbol: 'trash',
            destructive: true,
            onPress: onDelete,
          },
        ],
      ]}
    />
  );
}
