import { Image } from 'expo-image';
import { Modal, Pressable, Text } from 'react-native';
import { useMissingPhoto } from '@/components/film-log/use-missing-photo';
import { SafelightRoot } from '@/components/safelight/safelight-overlay';
import { photoUri } from '@/lib/film-log-photos';

interface PhotoViewerProps {
  visible: boolean;
  fileName: string | null;
  onClose: () => void;
}

export function PhotoViewer({ visible, fileName, onClose }: PhotoViewerProps) {
  const { missing, onError } = useMissingPhoto(fileName);
  return (
    <Modal
      visible={visible && !!fileName}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <SafelightRoot opaque>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          className="flex-1 items-center justify-center bg-black/95"
        >
          {missing ? (
            <Text className="px-8 text-center text-base text-white">
              This photo is no longer on this device.
            </Text>
          ) : fileName ? (
            <Image
              source={{ uri: photoUri(fileName) }}
              style={{ width: '100%', height: '80%' }}
              contentFit="contain"
              onError={onError}
            />
          ) : null}
          <Text className="absolute right-5 top-14 text-base font-semibold text-white">
            Close
          </Text>
        </Pressable>
      </SafelightRoot>
    </Modal>
  );
}
