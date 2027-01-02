import type { ComponentType } from 'react';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';
import { SAFELIGHT_OVERLAY } from '@/theme/safelight';
import { loadMultiplyView } from '../../../modules/dorkroom-safelight';

/** React Native draws `mixBlendMode` from Android 10 (API 29) on. Below it the
 * style is dropped, and the overlay would be a solid red sheet over the app. */
const HAS_BLEND_MODES = Number(Platform.Version) >= 29;

const NativeMultiply: ComponentType<ViewProps> | null = HAS_BLEND_MODES
  ? null
  : loadMultiplyView();

/** A full-size red view that multiplies what is under it (`SafelightOverlay`). */
export function MultiplyFill() {
  if (NativeMultiply) {
    return (
      <NativeMultiply pointerEvents="none" style={StyleSheet.absoluteFill} />
    );
  }
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: SAFELIGHT_OVERLAY, mixBlendMode: 'multiply' },
      ]}
    />
  );
}
