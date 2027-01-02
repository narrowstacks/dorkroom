import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBackdropStyle } from '@/components/gradient-background';

const CONTENT = {
  flexGrow: 1,
  justifyContent: 'center',
  gap: 16,
  paddingHorizontal: 16,
  paddingVertical: 64,
} as const;

/**
 * A short message with its buttons in the middle of the screen: a screen that
 * failed to draw, or a link to a page the app does not have. Reads no
 * navigation state, which may be what broke.
 */
export function CenteredScreen({ children }: { children: ReactNode }) {
  const backdrop = useBackdropStyle();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        backdrop,
        { flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <ScrollView contentContainerStyle={CONTENT}>{children}</ScrollView>
    </View>
  );
}
