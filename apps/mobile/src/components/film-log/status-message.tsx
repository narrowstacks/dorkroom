import { useEffect } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import { Surface } from '@/components/surface';

/** A result or a failure, shown until the next step and spoken once, since a
 * screen reader would not notice it appear. */
export function StatusMessage({ text }: { text: string }) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return (
    <Surface>
      <Text className="text-base text-ink-80">{text}</Text>
    </Surface>
  );
}
