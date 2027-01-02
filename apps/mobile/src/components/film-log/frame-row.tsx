import { Link, router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { groupRowClassName } from '@/components/surface-style';
import { withMissingPhoto } from '@/lib/frame-row-text';
import { FrameRowContent } from './frame-row-content';
import type { FrameRowProps } from './frame-row-props';
import { useMissingPhoto } from './use-missing-photo';

type FrameAction = 'viewPhoto' | 'showOnMap';

/**
 * One frame in a roll's grouped list: the edge number in a fixed column in the
 * phase hue, a thumbnail only when there is a photo, the exposure, then lens,
 * back and place, the first line of the notes, and grey glyphs for a location
 * (`mappin`) and a frame logged from the Meter. At the accessibility text sizes
 * the row stacks: number, photo and glyphs on a first line, the text full width
 * below. One VoiceOver button whose label carries the glyphs (a
 * wrapper view; see below).
 *
 * A tap opens the frame. A long press shows a native context menu (expo-router
 * `Link.Menu`) with the frame's existing actions: Edit frame, View photo and
 * Show roll map, each only when it applies. VoiceOver gets the last two as
 * custom actions.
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
  const actions: { name: FrameAction; label: string }[] = [];
  if (photoFileName) actions.push({ name: 'viewPhoto', label: 'View photo' });
  if (text.located) {
    actions.push({ name: 'showOnMap', label: 'Show roll map' });
  }

  return (
    // The VoiceOver element is this wrapper, not the Pressable: `Link.Menu`
    // mounts its trigger in a native view with `display: contents`, and the
    // accessibility tree skips that view's subtree, so a label on the
    // Pressable reached no one. A double-tap is `onAccessibilityTap`.
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={text.accessibilityLabel}
      accessibilityHint="Opens the frame to edit it."
      accessibilityActions={actions}
      onAccessibilityTap={() => router.push(href)}
      onAccessibilityAction={(event) => {
        const name = event.nativeEvent.actionName;
        if (name === 'viewPhoto') onViewPhoto();
        if (name === 'showOnMap') onShowOnMap();
      }}
    >
      <Link href={href} push asChild>
        <Link.Trigger>
          <Pressable
            className={`${groupRowClassName(index, count)} active:opacity-70`}
          >
            <FrameRowContent
              text={text}
              photoFileName={photoFileName}
              photoMissing={missing}
              onPhotoError={onError}
            />
          </Pressable>
        </Link.Trigger>
        <Link.Menu>
          <Link.MenuAction icon="pencil" onPress={() => router.push(href)}>
            Edit frame
          </Link.MenuAction>
          {photoFileName ? (
            <Link.MenuAction icon="photo" onPress={onViewPhoto}>
              View photo
            </Link.MenuAction>
          ) : null}
          {text.located ? (
            <Link.MenuAction icon="map" onPress={onShowOnMap}>
              Show roll map
            </Link.MenuAction>
          ) : null}
        </Link.Menu>
      </Link>
    </View>
  );
}
