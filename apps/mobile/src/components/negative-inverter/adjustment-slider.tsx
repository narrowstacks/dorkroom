import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AppSlider } from '@/components/app-slider';
import { AppSymbol } from '@/components/app-symbol';
import { usePhaseHue } from '@/theme/use-phase-accent';
import {
  type AdjustmentSpec,
  CHROME_TEXT_SCALE,
  formatAdjustment,
  isDefaultAdjustment,
} from './editor-layout';

export interface AdjustmentSliderProps {
  spec: AdjustmentSpec;
  value: number;
  /** Hide the end labels, to give a small phone's photo the room. */
  compact?: boolean;
  /** Every move, for the live preview. Must not cause a screen re-render. */
  onPreview: (value: number) => void;
  /** On release, to commit the value. */
  onCommit: (value: number) => void;
  /** Put this adjustment back to its default. */
  onReset: () => void;
  className?: string;
}

/**
 * The one slider of the adjustments panel, with its value and a reset. The
 * readout tracks the drag locally, so only this row re-renders while the
 * canvas redraws from the previewed uniforms.
 */
export function AdjustmentSlider({
  spec,
  value,
  compact = false,
  onPreview,
  onCommit,
  onReset,
  className = '',
}: AdjustmentSliderProps) {
  const hue = usePhaseHue();
  // The value mid-drag; null when idle, so the committed value shows.
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? value;
  const atDefault = isDefaultAdjustment(spec.key, shown);
  const readout = formatAdjustment(spec.key, shown);

  return (
    <View className={className}>
      <View className="flex-row items-center gap-2">
        <AppSlider
          grow
          minimumValue={spec.min}
          maximumValue={spec.max}
          step={spec.step}
          value={value}
          onValueChange={(v) => {
            setDragging(v);
            onPreview(v);
          }}
          onSlidingComplete={(v) => {
            setDragging(null);
            onCommit(v);
          }}
          minimumTrackTintColor={hue}
          accessibilityLabel={spec.label}
          accessibilityValue={{ text: readout }}
          accessibilityHint={`Slide toward ${spec.ends[0]} or ${spec.ends[1]}`}
        />
        {/* The minimum width is on a view: see `OptionRow`. */}
        <View className="min-w-16">
          <Text
            maxFontSizeMultiplier={CHROME_TEXT_SCALE}
            className="text-right text-base font-semibold text-white"
            style={{ fontVariant: ['tabular-nums'] }}
            importantForAccessibility="no"
            accessibilityElementsHidden
          >
            {readout}
          </Text>
        </View>
        <Pressable
          onPress={onReset}
          disabled={atDefault}
          accessibilityRole="button"
          accessibilityLabel={`Reset ${spec.label}`}
          accessibilityState={{ disabled: atDefault }}
          className="min-h-touch min-w-touch items-center justify-center rounded-full border-hw border-line bg-surface active:opacity-70"
        >
          <AppSymbol
            name="arrow.uturn.backward"
            size={16}
            tintColor={atDefault ? 'rgba(255,255,255,0.3)' : '#ffffff'}
          />
        </Pressable>
      </View>
      {compact ? null : (
        <View
          className="-mt-1 flex-row justify-between pr-[128px]"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Text
            maxFontSizeMultiplier={CHROME_TEXT_SCALE}
            className="text-xs text-ink-50"
          >
            {spec.ends[0]}
          </Text>
          <Text
            maxFontSizeMultiplier={CHROME_TEXT_SCALE}
            className="text-xs text-ink-50"
          >
            {spec.ends[1]}
          </Text>
        </View>
      )}
    </View>
  );
}
