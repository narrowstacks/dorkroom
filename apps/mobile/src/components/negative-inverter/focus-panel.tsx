import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { AppSlider } from '@/components/app-slider';
import { GlassCard } from '@/components/glass-card';
import type { LiveFocus } from '@/hooks/use-live-inverter';
import { EditorButton } from './editor-button';
import { CHROME_TEXT_SCALE, FOCUS_COLOR } from './editor-layout';

export interface FocusPanelProps {
  focus: LiveFocus;
  /** Where the lens is now, for the slider to show while autofocus has it. */
  lens: number;
  /** The lens position, 0 (near) to 1 (far); `commit` on release. */
  onLens: (lens: number, commit: boolean) => void;
  onAuto: () => void;
  onDone: () => void;
  compact?: boolean;
}

const percent = (lens: number) => `${Math.round(lens * 100)}%`;

/**
 * Manual focus for live mode: a near-to-far slider that locks the lens, and
 * a way back to autofocus. A tap on the stage still focuses on a point.
 */
export function FocusPanel({
  focus,
  lens,
  onLens,
  onAuto,
  onDone,
  compact = false,
}: FocusPanelProps) {
  const [dragging, setDragging] = useState<number | null>(null);
  const value = focus.mode === 'manual' ? focus.lens : lens;
  const shown = dragging ?? value;
  const manual = focus.mode === 'manual' || dragging !== null;
  const readout = manual ? percent(shown) : 'Auto';

  return (
    <GlassCard compact style={{ flexGrow: 1 }} className="flex-1 gap-1">
      <View className="flex-row items-center gap-2">
        <AppSlider
          grow
          minimumValue={0}
          maximumValue={1}
          step={0.005}
          value={value}
          onSlidingStart={() => void Haptics.selectionAsync()}
          onValueChange={(v) => {
            setDragging(v);
            onLens(v, false);
          }}
          onSlidingComplete={(v) => {
            setDragging(null);
            onLens(v, true);
          }}
          minimumTrackTintColor={manual ? FOCUS_COLOR : 'rgba(255,255,255,0.5)'}
          accessibilityLabel="Manual focus"
          accessibilityValue={{ text: readout }}
          accessibilityHint="Slide toward near or far to lock the focus"
        />
        {/* The minimum width is on a view: see `OptionRow`. */}
        <View className="min-w-14">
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
      </View>
      {compact ? null : (
        <View
          className="-mt-1 flex-row justify-between pr-[64px]"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Text
            maxFontSizeMultiplier={CHROME_TEXT_SCALE}
            className="text-xs text-ink-50"
          >
            Near
          </Text>
          <Text
            maxFontSizeMultiplier={CHROME_TEXT_SCALE}
            className="text-xs text-ink-50"
          >
            Far
          </Text>
        </View>
      )}
      <View className="flex-row items-center justify-end gap-2">
        <EditorButton
          label="Autofocus"
          icon="a.circle"
          showLabel
          selected={focus.mode === 'auto'}
          accessibilityHint="Goes back to continuous autofocus"
          onPress={onAuto}
        />
        <EditorButton
          label="Done"
          icon="checkmark"
          showLabel
          primary
          onPress={onDone}
        />
      </View>
    </GlassCard>
  );
}
