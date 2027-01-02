import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';
import { type MenuItem, MenuSheet } from '@/components/menu/menu-sheet';
import { groupRowClassName } from '@/components/surface-style';
import { withMissingPhoto } from '@/lib/frame-row-text';
import { FrameRowContent } from './frame-row-content';
import type { FrameRowProps } from './frame-row-props';
import { useMissingPhoto } from './use-missing-photo';

/**
 * See `frame-row.tsx`. Android has no context menu on links: a long press opens the
 * frame's actions in a sheet, and TalkBack gets them as custom actions.
 */
export function FrameRow({
  text: frameText,
  photoFileName,
  href,
  index,
  count,
  onViewPhoto,
  onShowOnMap,
}: FrameRowProps) {
  const { missing, onError } = useMissingPhoto(photoFileName);
  const text = missing ? withMissingPhoto(frameText) : frameText;
  const [menu, setMenu] = useState(false);
  const open = () => router.push(href);
  const items: MenuItem[] = [
    { label: 'Edit frame', symbol: 'pencil', onPress: open },
  ];
  const actions: { name: string; label: string }[] = [];
  if (photoFileName) {
    items.push({ label: 'View photo', symbol: 'photo', onPress: onViewPhoto });
    actions.push({ name: 'viewPhoto', label: 'View photo' });
  }
  if (text.located) {
    items.push({ label: 'Show roll map', symbol: 'map', onPress: onShowOnMap });
    actions.push({ name: 'showOnMap', label: 'Show roll map' });
  }
  return (
    <>
      <Pressable
        onPress={open}
        onLongPress={() => setMenu(true)}
        accessibilityRole="button"
        accessibilityLabel={text.accessibilityLabel}
        accessibilityHint="Opens the frame to edit it."
        accessibilityActions={actions}
        onAccessibilityAction={(event) => {
          const name = event.nativeEvent.actionName;
          if (name === 'viewPhoto') onViewPhoto();
          if (name === 'showOnMap') onShowOnMap();
        }}
        className={`${groupRowClassName(index, count)} active:opacity-70`}
      >
        <FrameRowContent
          text={text}
          photoFileName={photoFileName}
          photoMissing={missing}
          onPhotoError={onError}
        />
      </Pressable>
      <MenuSheet
        visible={menu}
        title={`Frame ${text.number}`}
        groups={[items]}
        onClose={() => setMenu(false)}
      />
    </>
  );
}
