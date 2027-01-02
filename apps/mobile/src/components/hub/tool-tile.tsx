import { Link, router } from 'expo-router';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { toHref } from '@/lib/href';
import { ToolTileContent } from './tool-tile-content';
import type { ToolTileProps } from './tool-tile-props';
import {
  favoriteActionLabel,
  favoriteMenuSubtitle,
  toolTileHint,
  toolTileLabel,
} from './tool-tile-text';

type TileAction = 'toggleFavorite';

/**
 * One tool on a phase hub: icon in the phase hue, label, one secondary line,
 * on a flat surface. A fixed width from the grid; a long label wraps inside
 * it. Tiles in a row share a height because the row stretches them and the
 * surface fills its tile. A wide tile puts the icon beside the text.
 *
 * A tap opens the tool (pushed on the hub). A long press shows a native
 * context menu (expo-router `Link.Menu`, as a frame row's) with "Add to
 * favorites" or "Remove from favorites"; VoiceOver gets the same as a custom
 * action. A favorite shows a small star in the top corner.
 */
export function ToolTile({
  tool,
  secondary,
  width,
  wide = false,
  favorite,
  favoritesFull,
  onToggleFavorite,
}: ToolTileProps) {
  const href = toHref(tool.route);
  const canToggle = favorite || !favoritesFull;
  // Offered even when the list is full, so VoiceOver can find it and hear why
  // it does nothing (the menu shows the same item disabled with the reason).
  const actions: { name: TileAction; label: string }[] = [
    { name: 'toggleFavorite', label: favoriteActionLabel(favorite) },
  ];
  const fullReason = favoriteMenuSubtitle(favorite, favoritesFull);
  return (
    // The VoiceOver element is this wrapper, not the Pressable: `Link.Menu`
    // mounts its trigger in a native view with `display: contents`, and the
    // accessibility tree skips that view's subtree (see FrameRow). A
    // double-tap is `onAccessibilityTap`.
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={toolTileLabel(tool.label, secondary, favorite)}
      accessibilityHint={toolTileHint(favorite, favoritesFull)}
      accessibilityActions={actions}
      onAccessibilityTap={() => router.push(href)}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName !== 'toggleFavorite') return;
        if (canToggle) onToggleFavorite();
        else if (fullReason) {
          AccessibilityInfo.announceForAccessibility(fullReason);
        }
      }}
      style={wide ? { flex: 1 } : { width }}
    >
      <Link href={href} push asChild>
        <Link.Trigger>
          <Pressable className="active:opacity-60" style={{ flex: 1 }}>
            <ToolTileContent
              tool={tool}
              secondary={secondary}
              wide={wide}
              favorite={favorite}
            />
          </Pressable>
        </Link.Trigger>
        <Link.Menu>
          <Link.MenuAction
            icon={favorite ? 'star.slash' : 'star'}
            disabled={!canToggle}
            subtitle={fullReason}
            onPress={onToggleFavorite}
          >
            {favoriteActionLabel(favorite)}
          </Link.MenuAction>
        </Link.Menu>
      </Link>
    </View>
  );
}
