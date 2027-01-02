import { router, Stack } from 'expo-router';
import { memo } from 'react';
import { offersSafelightButton } from '@/components/safelight/offer';
import { SafelightButton } from '@/components/safelight/safelight-button';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { usePhase } from '@/theme/phase-context';
import type { FilmLogHeaderItemsProps } from './header-items-props';

const openGear = () => router.push('/shoot/film-log/gear');
const openBackup = () => router.push('/shoot/film-log/backup');
const openRestore = () => router.push('/shoot/film-log/restore');

/**
 * The header's right side: `+` (New roll) and a More menu, native bar items.
 * They replace the stack's `headerRight`, so the safelight switch the phase
 * stack would put there is added back here while the stack offers it.
 */
// Memoized: its props change rarely, so a chip tap does not re-register
// the bar items. Its own hooks (phase, safelight) still re-render it.
export const FilmLogHeaderItems = memo(function FilmLogHeaderItems({
  hasRolls,
  onNewRoll,
}: FilmLogHeaderItemsProps) {
  const phase = usePhase();
  const { on } = useSafelight();
  return (
    <Stack.Toolbar placement="right">
      {/* With no rolls the empty state's own New roll button is the action. */}
      <Stack.Toolbar.Button
        icon="plus"
        accessibilityLabel="New roll"
        hidden={!hasRolls}
        onPress={onNewRoll}
      />
      <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="More">
        <Stack.Toolbar.MenuAction icon="camera" onPress={openGear}>
          Cameras & lenses
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction
          icon="square.and.arrow.up"
          onPress={openBackup}
        >
          Back up
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction
          icon="square.and.arrow.down"
          onPress={openRestore}
        >
          Restore
        </Stack.Toolbar.MenuAction>
      </Stack.Toolbar.Menu>
      <Stack.Toolbar.View hidden={!offersSafelightButton(phase, on)}>
        <SafelightButton />
      </Stack.Toolbar.View>
    </Stack.Toolbar>
  );
});
