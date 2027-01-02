import type { ReactElement } from 'react';
import { View } from 'react-native';
import { useBackdropStyle } from '@/components/gradient-background';
import { useHeaderClearance } from '@/hooks/use-header-clearance';

/**
 * The frame around a screen's one list. Android has no tab bar that shrinks,
 * and its header never insets a list, so this starts the list under the
 * header, where rows scroll out of sight instead of through the title.
 */
export function TabBarScrollView({ children }: { children: ReactElement }) {
  const backdrop = useBackdropStyle();
  const top = useHeaderClearance(0);
  return (
    <View style={[backdrop, { flex: 1, paddingTop: top }]}>{children}</View>
  );
}
