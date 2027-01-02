import { Pressable, StyleSheet } from 'react-native';
import { AppSymbol } from '@/components/app-symbol';
import { GlassPill } from '@/components/meter/glass-pill';
import { METER_MAX_FONT_SCALE } from '@/components/meter/over-video';
import { ScalingText } from '@/components/scaling-text';
import { useLineLimit } from '@/hooks/use-line-limit';
import { TOUCH_TARGET } from '@/theme/touch-target';

interface MeterNextStepProps {
  /** Visible text; the trusted part first, so truncation cuts the generic word. */
  label: string;
  /** The full spoken sentence. */
  accessibilityLabel: string;
  onPress: () => void;
  /** Keeps the pill clear of the right-hand control stack. */
  maxWidth: number;
}

/**
 * The Meter's next-step link ("Ilford HP5+ reciprocity") as a glass pill, since
 * a card row reads wrong over a live viewfinder. It lives in the top-left stack
 * under the settings gear, away from the shutter button and the toggle. Render
 * it only when there is a link: not rendering it is what hides it from VoiceOver.
 */
export function MeterNextStep({
  label,
  accessibilityLabel,
  onPress,
  maxWidth,
}: MeterNextStepProps) {
  const lines = useLineLimit(1);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens Reciprocity with this shutter time"
      style={{ maxWidth }}
    >
      <GlassPill style={styles.pill}>
        <AppSymbol name="hourglass" size={16} tintColor="#ffffff" />
        <ScalingText
          maxFontSizeMultiplier={METER_MAX_FONT_SCALE}
          numberOfLines={lines}
          ellipsizeMode="tail"
          style={styles.label}
        >
          {label}
        </ScalingText>
      </GlassPill>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    gap: 8,
    minHeight: TOUCH_TARGET,
    paddingVertical: 0,
    paddingHorizontal: 14,
  },
  label: { flexShrink: 1, color: '#ffffff', fontSize: 15, fontWeight: '600' },
});
