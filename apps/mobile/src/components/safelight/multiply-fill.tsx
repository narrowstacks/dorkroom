import { StyleSheet, View } from 'react-native';
import { SAFELIGHT_OVERLAY } from '@/theme/safelight';

/** A full-size red view that multiplies what is under it (`SafelightOverlay`). */
export function MultiplyFill() {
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
