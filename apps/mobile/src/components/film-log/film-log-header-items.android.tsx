import { router } from 'expo-router';
import { HeaderMenu } from '@/components/menu/header-menu';
import type { FilmLogHeaderItemsProps } from './header-items-props';

/** See `film-log-header-items.tsx`: the same actions, in Android's app bar. */
export function FilmLogHeaderItems({
  hasRolls,
  onNewRoll,
}: FilmLogHeaderItemsProps) {
  return (
    <HeaderMenu
      title="Film Log"
      // With no rolls the empty state's own New roll button is the action.
      primary={
        hasRolls
          ? { symbol: 'plus', label: 'New roll', onPress: onNewRoll }
          : undefined
      }
      groups={[
        [
          {
            label: 'Cameras & lenses',
            symbol: 'camera',
            onPress: () => router.push('/shoot/film-log/gear'),
          },
          {
            label: 'Back up',
            symbol: 'square.and.arrow.up',
            onPress: () => router.push('/shoot/film-log/backup'),
          },
          {
            label: 'Restore',
            symbol: 'square.and.arrow.down',
            onPress: () => router.push('/shoot/film-log/restore'),
          },
        ],
      ]}
    />
  );
}
