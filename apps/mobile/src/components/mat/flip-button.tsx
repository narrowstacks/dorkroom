import { ArrowLeftRight } from 'lucide-react-native';
import { Pressable } from 'react-native';

interface FlipButtonProps {
  accessibilityLabel: string;
  onPress: () => void;
}

export function FlipButton({ accessibilityLabel, onPress }: FlipButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className="min-h-touch min-w-touch items-center justify-center rounded-xl border-hw border-line bg-surface"
    >
      <ArrowLeftRight size={20} color="#ffffff" />
    </Pressable>
  );
}
