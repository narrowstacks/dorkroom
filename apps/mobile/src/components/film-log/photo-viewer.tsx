import { Image } from 'expo-image';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  initialWindowMetrics,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { SafelightRoot } from '@/components/safelight/safelight-overlay';
import { ModalRoot } from '@/components/window/modal-root';
import { photoUri } from '@/lib/film-log-photos';

interface PhotoViewerProps {
  visible: boolean;
  fileName: string | null;
  onClose: () => void;
}

/** One frame's photo, full screen. A tap anywhere closes it, as does Close. */
export function PhotoViewer({ visible, fileName, onClose }: PhotoViewerProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible && !!fileName}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <ModalRoot>
        <SafelightRoot opaque>
          <View
            accessibilityViewIsModal
            onAccessibilityEscape={onClose}
            className="flex-1 items-center justify-center bg-black/95"
          >
            {/* For fingers only: a screen reader has Close, below. */}
            <Pressable
              onPress={onClose}
              accessible={false}
              importantForAccessibility="no"
              style={StyleSheet.absoluteFill}
            />
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="absolute right-3 z-10 min-h-touch min-w-touch items-center justify-center px-3"
              style={{ top: (initialWindowMetrics?.insets ?? insets).top }}
            >
              <Text className="text-base font-semibold text-white">Close</Text>
            </Pressable>
            {fileName ? (
              <Image
                accessible
                accessibilityRole="image"
                accessibilityLabel="Photo of this frame"
                source={{ uri: photoUri(fileName) }}
                pointerEvents="none"
                style={{ width: '100%', height: '80%' }}
                contentFit="contain"
              />
            ) : null}
          </View>
        </SafelightRoot>
      </ModalRoot>
    </Modal>
  );
}
