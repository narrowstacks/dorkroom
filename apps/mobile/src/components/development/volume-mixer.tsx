import {
  convertDisplayToMl,
  convertMlToDisplay,
  formatDilutionDescription,
  formatVolume,
  getDefaultVolumeMl,
  getVolumePrecision,
  getVolumeStepSize,
  getVolumeUnitLabel,
  isStockDilution,
  type MixAmountText,
  parseDecimalInput,
  parseDilution,
  type VolumeUnit,
} from '@dorkroom/logic';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { CollapsibleSection } from '@/components/development/collapsible-section';
import { LabeledTextField } from '@/components/labeled-text-field';
import { PresetChipRow } from '@/components/preset-chip-row';
import { SegmentedControl } from '@/components/segmented-control';
import { Stepper } from '@/components/stepper';
import { useAnnounceResult } from '@/hooks/use-announce-result';
import { mixAnnouncement } from '@/lib/announce-result';
import { mixAmounts } from './mix-amounts';

interface VolumeMixerProps {
  /** Resolved dilution string for the recipe, e.g. "1+1", "1:50", "Stock". */
  dilutionString: string;
  /** What the developer's share of the mix is, from `developerPartOf`. */
  developerPart: 'concentrate' | 'stock';
}

const UNIT_OPTIONS: { label: string; value: VolumeUnit }[] = [
  { label: 'ml', value: 'ml' },
  { label: 'fl oz', value: 'floz' },
];

// Common tank sizes, in ml.
const VOLUME_PRESETS_ML = [250, 290, 500, 1000] as const;

function formatDisplay(ml: number, unit: VolumeUnit): string {
  return convertMlToDisplay(ml, unit).toFixed(getVolumePrecision(unit));
}

/** One amount to pour. A fl oz amount has its ml on a line of its own, so the
 * two fit beside the label on a narrow phone. VoiceOver reads the row as one. */
function MixAmountRow({
  label,
  text,
}: {
  label: string;
  /** Null while the total is not a usable amount. */
  text: MixAmountText | null;
}) {
  return (
    <View
      accessible
      className="flex-row items-center justify-between gap-3 py-1.5"
    >
      <Text className="text-ink-60">{label}</Text>
      <View className="flex-1 items-end">
        <Text className="text-right text-base font-semibold text-white">
          {text?.amount ?? '–'}
        </Text>
        {text?.inMl ? (
          <Text className="text-right text-sm text-ink-60">{text.inMl}</Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Interactive developer/water mixer. All math comes from @dorkroom/logic
 * (dilution-parser + volume-conversion); this component only holds the input
 * state (total volume + unit).
 */
export function VolumeMixer({
  dilutionString,
  developerPart,
}: VolumeMixerProps) {
  const [unit, setUnit] = useState<VolumeUnit>('ml');
  const [text, setText] = useState(() =>
    formatDisplay(getDefaultVolumeMl(), 'ml')
  );

  const displayValue = parseDecimalInput(text);
  const safeDisplay = Number.isFinite(displayValue) ? displayValue : 0;
  const volumeMl = convertDisplayToMl(safeDisplay, unit);

  const parsed = useMemo(() => parseDilution(dilutionString), [dilutionString]);
  const stock = useMemo(
    () => isStockDilution(dilutionString),
    [dilutionString]
  );
  const amounts = useMemo(
    () => (parsed && !stock ? mixAmounts(volumeMl, parsed, unit) : null),
    [parsed, stock, volumeMl, unit]
  );

  useAnnounceResult(mixAnnouncement(amounts, unit));

  const onToggleUnit = (next: VolumeUnit) => {
    if (next === unit) return;
    // Preserve the actual volume across the unit switch.
    setText(formatDisplay(volumeMl, next));
    setUnit(next);
  };

  const step = (direction: 1 | -1) => {
    const next = Math.max(0, safeDisplay + direction * getVolumeStepSize(unit));
    setText(next.toFixed(getVolumePrecision(unit)));
  };

  const selectPreset = (ml: number) => setText(formatDisplay(ml, unit));

  return (
    <CollapsibleSection
      title="Volume Mixer"
      subtitle={stock ? 'Stock — no mixing needed' : dilutionString}
      defaultExpanded={false}
    >
      <View className="gap-4">
        <View className="w-32 self-end">
          <SegmentedControl
            accent="teal"
            options={UNIT_OPTIONS}
            value={unit}
            onChange={onToggleUnit}
          />
        </View>

        {stock ? (
          <Text className="text-sm text-ink-60">
            No mixing needed — use developer stock (undiluted).
          </Text>
        ) : null}

        {!stock && !parsed ? (
          <Text className="text-sm text-amber-300">
            ⚠ Couldn’t parse dilution “{dilutionString}”.
          </Text>
        ) : null}

        {!stock && parsed ? (
          <>
            <View className="gap-2">
              <LabeledTextField
                label={`Total volume (${getVolumeUnitLabel(unit)})`}
                value={text}
                onChangeText={setText}
                keyboardType="decimal-pad"
              />
              <Stepper
                label={`Total volume (${getVolumeUnitLabel(unit)})`}
                value={`${text} ${getVolumeUnitLabel(unit)}`}
                onDecrement={() => step(-1)}
                onIncrement={() => step(1)}
              />
              <PresetChipRow
                accent="teal"
                options={VOLUME_PRESETS_ML.map((ml) => ({
                  label: formatVolume(ml, unit),
                  value: ml,
                }))}
                value={VOLUME_PRESETS_ML.find(
                  (ml) => Math.abs(ml - volumeMl) < 0.5
                )}
                onSelect={selectPreset}
              />
            </View>

            <View>
              <MixAmountRow
                label="Developer"
                text={amounts?.developer ?? null}
              />
              <MixAmountRow label="Water" text={amounts?.water ?? null} />
              <Text className="mt-1 text-sm text-ink-50">
                {formatDilutionDescription(parsed, developerPart)}
              </Text>
            </View>
          </>
        ) : null}
      </View>
    </CollapsibleSection>
  );
}
