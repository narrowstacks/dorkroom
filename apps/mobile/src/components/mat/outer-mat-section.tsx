import {
  formatMatPresetLabel,
  MAT_PRESETS,
  type MatCalculatorState,
  type MeasurementUnit,
  parseMatInput,
  type UseMatCalculatorReturn,
} from '@dorkroom/logic';
import { View } from 'react-native';
import { PresetChipRow } from '@/components/preset-chip-row';
import { ResponsiveRow } from '@/components/responsive-row';
import { SectionLabel } from '@/components/section-label';
import { FlipButton } from './flip-button';
import { MatLengthField } from './mat-length-field';

interface OuterMatSectionProps {
  values: MatCalculatorState;
  set: UseMatCalculatorReturn['set'];
  unit: MeasurementUnit;
}

/** The outer mat's width and height, with a button that swaps them. */
export function OuterMatFields({ values, set, unit }: OuterMatSectionProps) {
  return (
    <ResponsiveRow
      trailing={
        <FlipButton
          accessibilityLabel="Flip outer mat orientation"
          onPress={() => {
            set('outerW', values.outerH);
            set('outerH', values.outerW);
          }}
        />
      }
    >
      <MatLengthField
        label="Width"
        unit={unit}
        value={values.outerW}
        onChange={(value) => set('outerW', value)}
      />
      <MatLengthField
        label="Height"
        unit={unit}
        value={values.outerH}
        onChange={(value) => set('outerH', value)}
      />
    </ResponsiveRow>
  );
}

/** Stock mat sizes, one tap each. */
export function CommonMatSizes({ values, set, unit }: OuterMatSectionProps) {
  const activePreset = MAT_PRESETS.find(
    (preset) =>
      parseMatInput(values.outerW) === preset.w &&
      parseMatInput(values.outerH) === preset.h
  );

  return (
    <View className="gap-2">
      <SectionLabel>Common sizes</SectionLabel>
      <PresetChipRow
        accent="rose"
        options={MAT_PRESETS.map((preset) => ({
          label: formatMatPresetLabel(preset, unit),
          value: `${preset.w}x${preset.h}`,
        }))}
        value={activePreset ? `${activePreset.w}x${activePreset.h}` : undefined}
        onSelect={(key) => {
          const preset = MAT_PRESETS.find(
            (candidate) => `${candidate.w}x${candidate.h}` === key
          );
          if (!preset) return;
          set('outerW', String(preset.w));
          set('outerH', String(preset.h));
        }}
      />
    </View>
  );
}
