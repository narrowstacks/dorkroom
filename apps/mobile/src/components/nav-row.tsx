import { Pressable, Text, View } from 'react-native';

interface NavRowProps {
  label: string;
  value: string;
  onPress: () => void;
}

/** Summary row that opens a settings sheet. */
export function NavRow({ label, value, onPress }: NavRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="min-h-touch flex-row items-center justify-between gap-3 rounded-xl border-hw border-line bg-surface px-4 py-3"
    >
      <View className="min-w-0 flex-1 gap-0.5">
        <Text className="text-xs text-ink-50">{label}</Text>
        <Text className="text-base font-semibold text-white">{value}</Text>
      </View>
      <Text className="text-lg text-ink-40">›</Text>
    </Pressable>
  );
}
