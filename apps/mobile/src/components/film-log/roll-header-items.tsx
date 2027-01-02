import { router, Stack } from 'expo-router';
import { memo } from 'react';
import { offersSafelightButton } from '@/components/safelight/offer';
import { SafelightButton } from '@/components/safelight/safelight-button';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { shareRollAsCsv, shareRollAsGpx } from '@/lib/film-log-share';
import { usePhase } from '@/theme/phase-context';
import type { RollHeaderItemsProps } from './header-items-props';
import { addFramePath, editRollPath, rollMapPath } from './roll-paths';

/**
 * The header's right side: `+` (Add frame) and a More menu, native bar items.
 * They replace the stack's `headerRight`, so the safelight switch the phase
 * stack would put there is added back here while the stack offers it.
 */
// Memoized: its props change rarely, so a re-render of the page does not
// re-register the bar items. Its own hooks (phase, safelight) still re-render it.
export const RollHeaderItems = memo(function RollHeaderItems({
  rollId,
  hasFrames,
  located,
  onDelete,
}: RollHeaderItemsProps) {
  const phase = usePhase();
  const { on } = useSafelight();
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button
        icon="plus"
        accessibilityLabel="Add frame"
        onPress={() => router.push(addFramePath(rollId))}
      />
      <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="More">
        <Stack.Toolbar.MenuAction
          icon="pencil"
          onPress={() => router.push(editRollPath(rollId))}
        >
          Edit roll
        </Stack.Toolbar.MenuAction>
        {located ? (
          <Stack.Toolbar.MenuAction
            icon="map"
            onPress={() => router.push(rollMapPath(rollId))}
          >
            Show map
          </Stack.Toolbar.MenuAction>
        ) : null}
        <Stack.Toolbar.Menu icon="square.and.arrow.up" title="Share">
          <Stack.Toolbar.MenuAction
            icon="tablecells"
            disabled={!hasFrames}
            subtitle={hasFrames ? undefined : 'Log a frame to export.'}
            onPress={() => void shareRollAsCsv(rollId)}
          >
            Export CSV
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="mappin"
            disabled={!located}
            subtitle={
              located ? undefined : 'Add a location to a frame to export GPX.'
            }
            onPress={() => void shareRollAsGpx(rollId)}
          >
            Export GPX
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        {/* An inline section, so Delete sits apart below a separator. */}
        <Stack.Toolbar.Menu inline>
          <Stack.Toolbar.MenuAction icon="trash" destructive onPress={onDelete}>
            Delete roll
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
      <Stack.Toolbar.View hidden={!offersSafelightButton(phase, on)}>
        <SafelightButton />
      </Stack.Toolbar.View>
    </Stack.Toolbar>
  );
});
