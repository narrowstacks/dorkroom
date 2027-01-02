import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { MenuSheet } from '@/components/menu/menu-sheet';
import { toHref } from '@/lib/href';
import { ToolTileContent } from './tool-tile-content';
import type { ToolTileProps } from './tool-tile-props';
import {
  favoriteActionLabel,
  favoriteMenuSubtitle,
  toolTileHint,
  toolTileLabel,
} from './tool-tile-text';

/**
 * See `tool-tile.tsx`. Android has no context menu on links: a long press opens the
 * favorites action in a sheet, and TalkBack gets it as a custom action.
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
  const [menu, setMenu] = useState(false);
  const canToggle = favorite || !favoritesFull;
  const fullReason = favoriteMenuSubtitle(favorite, favoritesFull);
  // Offered even when the list is full, so TalkBack can find it and say why it
  // does nothing.
  const actions = [
    { name: 'toggleFavorite', label: favoriteActionLabel(favorite) },
  ];
  return (
    <View style={wide ? { flex: 1 } : { width }}>
      <Pressable
        onPress={() => router.push(toHref(tool.route))}
        onLongPress={() => setMenu(true)}
        accessibilityRole="button"
        accessibilityLabel={toolTileLabel(tool.label, secondary, favorite)}
        accessibilityHint={toolTileHint(favorite, favoritesFull)}
        accessibilityActions={actions}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName !== 'toggleFavorite') return;
          if (canToggle) onToggleFavorite();
          else if (fullReason) {
            AccessibilityInfo.announceForAccessibility(fullReason);
          }
        }}
        className="active:opacity-60"
        style={{ flex: 1 }}
      >
        <ToolTileContent
          tool={tool}
          secondary={secondary}
          wide={wide}
          favorite={favorite}
        />
      </Pressable>
      <MenuSheet
        visible={menu}
        title={tool.label}
        groups={[
          [
            {
              label: favoriteActionLabel(favorite),
              symbol: favorite ? 'star.slash' : 'star',
              disabled: !canToggle,
              reason: fullReason,
              onPress: onToggleFavorite,
            },
          ],
        ]}
        onClose={() => setMenu(false)}
      />
    </View>
  );
}
