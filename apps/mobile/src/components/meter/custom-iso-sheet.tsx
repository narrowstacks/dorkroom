import { parseDecimalInput } from '@dorkroom/logic';
import { useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { Button } from '@/components/button';
import { CommitButton } from '@/components/commit-button';
import { LabeledTextField } from '@/components/labeled-text-field';
import { ResponsiveRow } from '@/components/responsive-row';
import {
  SafelightOverlay,
  SafelightRoot,
} from '@/components/safelight/safelight-overlay';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { KeyboardPad } from '@/components/window/keyboard-pad';
import { ModalRoot } from '@/components/window/modal-root';

interface CustomIsoSheetProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (iso: number) => void;
}

/**
 * Centered alert-style pop-up for an off-list ISO/EI (e.g. 8), reached from the
 * wheel's "Custom". The input auto-focuses so the keyboard rises immediately;
 * tapping the scrim or Cancel dismisses, return/Set ISO commits.
 */
export function CustomIsoSheet({
  visible,
  onClose,
  onSubmit,
}: CustomIsoSheetProps) {
  const [text, setText] = useState('');
  const input = useRef<TextInput>(null);
  const { on: safelight } = useSafelight();
  const submit = () => {
    const value = parseDecimalInput(text);
    if (!Number.isFinite(value) || value <= 0) return;
    onSubmit(value);
    onClose();
  };
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      // Android raises no keyboard for a field focused before its window is
      // up, so there the focus waits for it (and `autoFocus` is off below).
      onShow={
        Platform.OS === 'android' ? () => input.current?.focus() : undefined
      }
    >
      <ModalRoot>
        <SafelightRoot overlay={false}>
          <Animated.View
            entering={FadeIn.duration(160)}
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.scrim]}
          />
          <KeyboardPad>
            <View className="flex-1 items-center justify-center px-6">
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Dismiss Custom ISO"
              />
              {/* Scrolls only when large text makes the card taller than the
                  room the keyboard leaves. */}
              <ScrollView
                // Beside the scrim, so a modal here leaves the scrim out too.
                accessibilityViewIsModal
                onAccessibilityEscape={onClose}
                className="w-full max-w-[340px]"
                style={{ flexGrow: 0, maxHeight: '100%' }}
                alwaysBounceVertical={false}
                keyboardShouldPersistTaps="handled"
              >
                <Animated.View
                  entering={ZoomIn.duration(160)}
                  className="gap-4 rounded-2xl bg-[#161618] p-5"
                  // The overlay needs the card clipped and isolated; normal mode is as before.
                  style={
                    safelight
                      ? { isolation: 'isolate', overflow: 'hidden' }
                      : undefined
                  }
                >
                  <Text
                    accessibilityRole="header"
                    className="text-center text-lg font-semibold text-white"
                  >
                    Custom ISO
                  </Text>
                  <LabeledTextField
                    label="ISO / EI"
                    value={text}
                    onChangeText={setText}
                    keyboardType="numeric"
                    placeholder="e.g. 8"
                    // eslint-disable-next-line jsx-a11y/no-autofocus -- intentional: this pop-up exists only to capture an ISO value, so the keyboard should rise immediately
                    autoFocus={Platform.OS === 'ios'}
                    inputRef={input}
                    onSubmitEditing={submit}
                  />
                  <ResponsiveRow>
                    <Button label="Cancel" onPress={onClose} />
                    <CommitButton onPress={submit} label="Set ISO" />
                  </ResponsiveRow>
                  {/* The dialog window is transparent, so the overlay lives on the card. */}
                  <SafelightOverlay />
                </Animated.View>
              </ScrollView>
            </View>
          </KeyboardPad>
        </SafelightRoot>
      </ModalRoot>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(0,0,0,0.6)' },
});
