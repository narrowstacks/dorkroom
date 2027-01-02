import { useCallback, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import {
  OptionPickerSheet,
  type PickerOption,
} from '@/components/development/option-picker-sheet';
import { PickerChevron } from '@/components/picker-chevron';
import { isLargeTextScale } from '@/lib/dynamic-type';

interface PickerFieldProps<T extends string | number> {
  /** Field name, shown above the trigger and used as the sheet title. */
  label: string;
  options: PickerOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Trigger text when `value` matches no option (e.g. an off-dial value). */
  placeholder?: string;
}

/**
 * A labelled trigger that opens an `OptionPickerSheet` to pick one option.
 * The sheet closes on selection; the trigger shows the selected label and
 * its sublabel, and VoiceOver reads "<label>: <selected>".
 */
export function PickerField<T extends string | number>({
  label,
  options,
  value,
  onChange,
  placeholder = 'Select',
}: PickerFieldProps<T>) {
  const [open, setOpen] = useState(false);
  // Let the selection wrap at large text sizes instead of truncating it.
  const lines = isLargeTextScale(useWindowDimensions().fontScale)
    ? undefined
    : 1;
  const selected = options.find((option) => option.value === value);
  const close = useCallback(() => setOpen(false), []);
  const handleChange = useCallback(
    (next: T) => {
      onChange(next);
      setOpen(false);
    },
    [onChange]
  );

  return (
    <View className="gap-1">
      <Text className="text-sm text-ink-60">{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        accessibilityHint="Opens a list to choose from"
        className="min-h-touch flex-row items-center justify-between gap-3 rounded-xl border-hw border-line bg-surface px-4 py-3"
      >
        <View className="flex-1">
          <Text className="text-base text-white" numberOfLines={lines}>
            {selected?.label ?? placeholder}
          </Text>
          {selected?.sublabel ? (
            <Text className="text-sm text-ink-50" numberOfLines={lines}>
              {selected.sublabel}
            </Text>
          ) : null}
        </View>
        <PickerChevron />
      </Pressable>
      <OptionPickerSheet
        visible={open}
        title={label}
        options={options}
        value={value}
        onChange={handleChange}
        onClose={close}
      />
    </View>
  );
}
