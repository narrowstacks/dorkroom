import { type ReactNode, useEffect } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  SlideInDown,
  useAnimatedStyle,
} from 'react-native-reanimated';
import {
  initialWindowMetrics,
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  SafelightOverlay,
  SafelightRoot,
} from '@/components/safelight/safelight-overlay';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { ModalRoot } from '@/components/window/modal-root';
import { useModalDismissed } from '@/components/window/use-modal-dismissed';
import { useKeyboardHeightValue } from '@/hooks/use-keyboard-height-value';
import {
  SHEET_TITLE_MAX_FONT_SCALE,
  sheetBottomPadding,
  sheetMaxHeight,
} from './bottom-sheet-layout';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Fires after the sheet has fully dismissed, e.g. to present
   * something else that must not be stacked on it. */
  onDismiss?: () => void;
  children: ReactNode;
  /**
   * Label for the header's dismiss action. Defaults to "Done". Sheets whose
   * body has its own commit button (e.g. a save/add form) should pass
   * "Cancel" here, since the header action only discards — it never saves.
   */
  dismissLabel?: string;
}

// Scrim fade and panel slide share this duration so they ramp up in lockstep —
// the scrim never darkens ahead of the panel arriving.
const ENTER_MS = 260;

// Sizes without a line height: a Tailwind text size class also sets one, and
// that line height is not held to `maxFontSizeMultiplier`, so at the largest
// text sizes it made the header several times taller than its text.
const TITLE_TEXT = { fontSize: 18 } as const;
const DISMISS_TEXT = { fontSize: 16 } as const;

/**
 * A bottom-anchored sheet on RN Modal. The Modal itself does no animation
 * (`animationType="none"`); the scrim fades and the panel slides via Reanimated
 * on one shared timeline. The scrim is a full-screen layer behind everything,
 * so it covers the page under the panel too.
 *
 * The panel rides on the keyboard and is never taller than what the keyboard
 * and the status bar leave, so its title and dismiss action stay on screen. A
 * list or scroll view that is a direct child shrinks to fit; anything wrapped
 * in a `View` needs `shrink` on that wrapper.
 */
export function BottomSheet(props: BottomSheetProps) {
  const { visible, onClose, onDismiss } = props;
  const screenInsets = useSafeAreaInsets();
  // A sheet opens with the keyboard down: one left up by the form under it
  // belongs to a field this sheet covers.
  useEffect(() => {
    if (visible) Keyboard.dismiss();
  }, [visible]);
  useModalDismissed(visible, onDismiss);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onDismiss={onDismiss}
    >
      {/* The sheet covers the window, so it takes the window's insets: the
          screen's (a tab's, which includes the tab bar) left an empty band under
          the content. Only the context, not a `SafeAreaProvider`: its native
          view hid every sheet after the first from VoiceOver. */}
      <ModalRoot>
        <SafeAreaInsetsContext.Provider
          value={initialWindowMetrics?.insets ?? screenInsets}
        >
          <BottomSheetBody {...props} />
        </SafeAreaInsetsContext.Provider>
      </ModalRoot>
    </Modal>
  );
}

function BottomSheetBody({
  title,
  onClose,
  children,
  dismissLabel = 'Done',
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { on: safelight } = useSafelight();
  const keyboardHeight = useKeyboardHeightValue();
  // Reading the shared value here means the movement follows the keyboard's own
  // animation curve (smooth + quick).
  const liftStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -keyboardHeight.value }],
  }));
  const fitStyle = useAnimatedStyle(() => ({
    maxHeight: sheetMaxHeight({
      windowHeight,
      topInset: insets.top,
      keyboardHeight: keyboardHeight.value,
    }),
    paddingBottom: sheetBottomPadding(insets.bottom, keyboardHeight.value),
  }));
  return (
    <SafelightRoot overlay={false}>
      <Animated.View
        entering={FadeIn.duration(ENTER_MS)}
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: 'rgba(0,0,0,0.6)' },
        ]}
      />
      <Pressable
        className="flex-1"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={`Dismiss ${title}`}
      />
      {/* Outer view tracks the keyboard; inner keeps the slide-in entrance.
          A modal to VoiceOver: focus stays in the panel, and the two-finger
          scrub closes it. Android gives a Modal its own window, which does the
          first by itself, and Back does the second. */}
      <Animated.View
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
        style={liftStyle}
      >
        <Animated.View
          entering={SlideInDown.duration(ENTER_MS)}
          className="rounded-t-3xl bg-[#161618] px-5 pt-4"
          style={[
            fitStyle,
            safelight ? { overflow: 'hidden', isolation: 'isolate' } : null,
          ]}
        >
          <View className="mb-4 flex-row items-center justify-between gap-3">
            {/* Shrinks and wraps, so a large text size never runs the title
                  under the dismiss action. */}
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={SHEET_TITLE_MAX_FONT_SCALE}
              className="flex-1 font-semibold text-white"
              style={TITLE_TEXT}
            >
              {title}
            </Text>
            <Pressable
              className="min-h-touch min-w-touch items-center justify-center"
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={dismissLabel}
            >
              <Text
                maxFontSizeMultiplier={SHEET_TITLE_MAX_FONT_SCALE}
                className="font-semibold text-ink-70"
                style={DISMISS_TEXT}
              >
                {dismissLabel}
              </Text>
            </Pressable>
          </View>
          {children}
          {/* The sheet window is transparent, so the overlay lives on the panel. */}
          <SafelightOverlay />
        </Animated.View>
      </Animated.View>
    </SafelightRoot>
  );
}
