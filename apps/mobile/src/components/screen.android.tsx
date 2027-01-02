import { useIsFocused } from 'expo-router';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useBackdropStyle } from '@/components/gradient-background';
import { useHeaderClearance } from '@/hooks/use-header-clearance';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';
import {
  BELOW_NAV_BAR,
  BELOW_STATUS_BAR,
  CONTENT_GAP,
  SCREEN_PADDING,
  type ScreenProps,
} from './screen-layout';

export { SCREEN_PADDING } from './screen-layout';

/** Room kept between a focused field and the keyboard. */
const ABOVE_KEYBOARD = 24;

/**
 * The scrolling screen on Android. Nothing insets a scroll view for the header
 * here, so the scroll view starts below it (or below the status bar) and its
 * content is cut off there instead of running through the title. The keyboard
 * never resizes the window either: the scroll view makes room for it and brings
 * the focused field into view.
 */
export function Screen({
  children,
  header,
  onScroll,
  contentBottomInset = 0,
}: ScreenProps) {
  const backdrop = useBackdropStyle();
  const focused = useIsFocused();
  const keyboardOffset = useKeyboardOffset();
  const pinnedTop = useHeaderClearance(BELOW_NAV_BAR, BELOW_STATUS_BAR);
  const plainTop = useHeaderClearance(0);
  return (
    <View
      style={[
        backdrop,
        { flex: 1, paddingTop: header === undefined ? plainTop : pinnedTop },
      ]}
    >
      {header === undefined ? null : (
        <View style={{ paddingHorizontal: SCREEN_PADDING, paddingBottom: 8 }}>
          {header}
        </View>
      )}
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        // Every mounted screen hears the keyboard; only the one in view moves.
        enabled={focused}
        bottomOffset={ABOVE_KEYBOARD}
        // The tab bar already keeps this much of the keyboard off the screen.
        extraKeyboardSpace={-keyboardOffset}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: SCREEN_PADDING,
          paddingBottom: SCREEN_PADDING + contentBottomInset,
          gap: CONTENT_GAP,
        }}
        onScroll={onScroll}
      >
        {children}
      </KeyboardAwareScrollView>
    </View>
  );
}
