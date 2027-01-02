import { Linking, Text, View } from 'react-native';
import { NeutralButton } from '@/components/neutral-button';

/** Shown when camera permission is missing. iOS asks only once and Android
 * twice, so after that the one button that can help opens Settings. */
export function PermissionFallback({
  canRequest,
  onRequest,
}: {
  canRequest: boolean;
  onRequest: () => void;
}) {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-[#0b0b0c] p-8">
      <Text className="text-center text-base text-ink-80">
        {canRequest
          ? 'Dorkroom needs camera access to meter your scene.'
          : 'Camera access is off. Turn it on in Settings to meter your scene.'}
      </Text>
      {canRequest ? (
        <NeutralButton onPress={onRequest} label="Allow camera" />
      ) : (
        <NeutralButton
          onPress={() => void Linking.openSettings()}
          label="Open Settings"
        />
      )}
    </View>
  );
}
