import { Text, View } from 'react-native';
import { NeutralButton } from '@/components/neutral-button';

/** Shown in place of recipes when none have ever loaded and the request failed.
 * After Retry the hook goes back to loading, so the caller shows its spinner. */
export function RecipesLoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <View className="items-center justify-center gap-3 px-8">
      <Text className="text-center text-base text-ink-70">
        Couldn’t load recipes. Check your connection and try again.
      </Text>
      <NeutralButton onPress={onRetry} label="Retry" />
    </View>
  );
}
