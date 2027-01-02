import {
  type MatCalculatorState,
  type MeasurementUnit,
  type UseMatCalculatorReturn,
} from '@dorkroom/logic';
import { Text, View } from 'react-native';
import { MatLengthField } from './mat-length-field';

interface BordersSectionProps {
  values: MatCalculatorState;
  set: UseMatCalculatorReturn['set'];
  unit: MeasurementUnit;
}

const fields = [
  ['Top', 'borderTop'],
  ['Bottom', 'borderBottom'],
  ['Left', 'borderLeft'],
  ['Right', 'borderRight'],
] as const;

export function BordersSection({ values, set, unit }: BordersSectionProps) {
  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap gap-3">
        {fields.map(([label, key]) => (
          <View key={key} className="min-w-[45%] flex-1">
            <MatLengthField
              label={label}
              unit={unit}
              value={values[key]}
              onChange={(value) => set(key, value)}
            />
          </View>
        ))}
      </View>
      <Text className="text-xs text-ink-50">
        {unit === 'metric'
          ? 'In centimeters. Accepts decimals, such as 7.5.'
          : 'Accepts decimals, fractions, and mixed fractions.'}
      </Text>
    </View>
  );
}
