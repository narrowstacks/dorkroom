import { Pressable, Text } from 'react-native';
import { ResponsiveRow } from '@/components/responsive-row';

interface ToggleButtonProps {
  label: string;
  active: boolean;
  onPress: () => void;
}

function ToggleButton({ label, active, onPress }: ToggleButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={`min-h-touch items-center justify-center rounded-xl ${active ? 'border-hw border-edge-strong bg-surface-strong' : 'border-hw border-line bg-surface'}`}
    >
      <Text className={active ? 'font-semibold text-white' : 'text-ink-70'}>
        {label}
      </Text>
    </Pressable>
  );
}

interface PreviewTogglesProps {
  showBlades: boolean;
  showBladeReadings: boolean;
  onBlades: (value: boolean) => void;
  onReadings: (value: boolean) => void;
}

/** Hide or show the blades and their readings on the drawing. */
export function PreviewToggles({
  showBlades,
  showBladeReadings,
  onBlades,
  onReadings,
}: PreviewTogglesProps) {
  return (
    <ResponsiveRow>
      <ToggleButton
        label={showBlades ? 'Hide blades' : 'Show blades'}
        active={showBlades}
        onPress={() => onBlades(!showBlades)}
      />
      <ToggleButton
        label={showBladeReadings ? 'Hide readings' : 'Show readings'}
        active={showBladeReadings}
        onPress={() => onReadings(!showBladeReadings)}
      />
    </ResponsiveRow>
  );
}
