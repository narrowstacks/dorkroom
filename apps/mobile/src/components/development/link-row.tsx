import * as Linking from 'expo-linking';
import { ExternalLink } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { useLineLimit } from '@/hooks/use-line-limit';
import { INK } from '@/theme/ink';
import { useDimInk } from '@/theme/use-phase-accent';

interface LinkRowProps {
  label: string;
  url: string;
  sublabel?: string;
}

/** A tappable row that opens an external URL (recipe info source, film DB). */
export function LinkRow({ label, url, sublabel }: LinkRowProps) {
  const iconColor = useDimInk(INK.icon);
  const lines = useLineLimit(1);
  return (
    <Pressable
      onPress={() => {
        void Linking.openURL(url);
      }}
      accessibilityRole="link"
      accessibilityLabel={label}
      className="min-h-touch flex-row items-center justify-between gap-3 py-2 active:opacity-60"
    >
      <View className="flex-1">
        <Text className="text-base text-white" numberOfLines={lines}>
          {label}
        </Text>
        {sublabel ? (
          <Text className="text-sm text-ink-50" numberOfLines={lines}>
            {sublabel}
          </Text>
        ) : null}
      </View>
      <ExternalLink size={18} color={iconColor} />
    </Pressable>
  );
}
