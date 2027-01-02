import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { PhotoViewer } from '@/components/film-log/photo-viewer';
import { useMissingPhoto } from '@/components/film-log/use-missing-photo';
import { photoUri } from '@/lib/film-log-photos';
import type { ShotPhoto } from '@/schemas/film-log.schema';

interface ShotPhotoRowProps {
  photo: ShotPhoto | undefined;
  onChoose: () => void;
  onRemove: () => void;
}

/** Shot-form photo control: thumbnail + view (full-screen) / remove, or a picker. */
export function ShotPhotoRow({ photo, onChoose, onRemove }: ShotPhotoRowProps) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const { missing, onError } = useMissingPhoto(photo?.fileName);
  return (
    <View className="gap-2">
      <Text className="text-sm text-ink-60">Photo</Text>
      {photo && missing ? (
        <View className="gap-2">
          <Text className="text-sm text-ink-70">
            This photo is no longer on this device. Remove it to choose another.
          </Text>
          <Button label="Remove" variant="destructive" onPress={onRemove} />
        </View>
      ) : photo ? (
        <View className="flex-row flex-wrap items-center gap-3">
          <Pressable
            onPress={() => setViewerOpen(true)}
            accessibilityRole="imagebutton"
            accessibilityLabel="View photo"
          >
            <Image
              source={{ uri: photoUri(photo.fileName) }}
              style={{ width: 64, height: 84, borderRadius: 8 }}
              contentFit="cover"
              onError={onError}
            />
          </Pressable>
          <Button label="View" onPress={() => setViewerOpen(true)} />
          <Button label="Remove" variant="destructive" onPress={onRemove} />
        </View>
      ) : (
        <Button label="Choose from library" onPress={onChoose} />
      )}
      <PhotoViewer
        visible={viewerOpen}
        fileName={photo?.fileName ?? null}
        onClose={() => setViewerOpen(false)}
      />
    </View>
  );
}
