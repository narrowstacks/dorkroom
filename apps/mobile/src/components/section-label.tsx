import { Text } from 'react-native';

/** A heading, so a screen reader can jump from section to section. */
export function SectionLabel({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="text-xs font-semibold uppercase tracking-wide text-ink-40"
    >
      {children}
    </Text>
  );
}
