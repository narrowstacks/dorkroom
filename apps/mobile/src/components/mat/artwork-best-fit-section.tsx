import {
  formatMatPreview,
  type MatCalculatorState,
  type MeasurementUnit,
  type UseMatCalculatorReturn,
} from '@dorkroom/logic';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { ResponsiveRow } from '@/components/responsive-row';
import { ToggleRow } from '@/components/toggle-row';
import { FlipButton } from './flip-button';
import { MatLengthField } from './mat-length-field';

interface ArtworkBestFitSectionProps {
  values: MatCalculatorState;
  set: UseMatCalculatorReturn['set'];
  unit: MeasurementUnit;
  applyBestFit: UseMatCalculatorReturn['applyBestFit'];
  bestFitPreview: UseMatCalculatorReturn['bestFitPreview'];
}

export function ArtworkBestFitSection({
  values,
  set,
  unit,
  applyBestFit,
  bestFitPreview,
}: ArtworkBestFitSectionProps) {
  return (
    <View className="gap-4">
      <ResponsiveRow
        trailing={
          <FlipButton
            accessibilityLabel="Flip artwork orientation"
            onPress={() => {
              set('artW', values.artH);
              set('artH', values.artW);
            }}
          />
        }
      >
        <MatLengthField
          label="Art width"
          unit={unit}
          value={values.artW}
          onChange={(value) => set('artW', value)}
        />
        <MatLengthField
          label="Art height"
          unit={unit}
          value={values.artH}
          onChange={(value) => set('artH', value)}
        />
      </ResponsiveRow>
      <MatLengthField
        label="Reveal per side"
        unit={unit}
        value={values.reveal}
        onChange={(value) => set('reveal', value)}
      />
      <ToggleRow
        label="Bottom-weight optical center"
        value={values.bottomWeight}
        onChange={(value) => set('bottomWeight', value)}
      />
      {bestFitPreview ? (
        <Text className="text-xs text-ink-50">
          Proposed: {formatMatPreview(bestFitPreview.top, unit)} T ·{' '}
          {formatMatPreview(bestFitPreview.bottom, unit)} B ·{' '}
          {formatMatPreview(bestFitPreview.left, unit)} L ·{' '}
          {formatMatPreview(bestFitPreview.right, unit)} R
        </Text>
      ) : null}
      <Button
        label="Apply best fit"
        variant={bestFitPreview ? 'tinted' : 'secondary'}
        onPress={applyBestFit}
        disabled={!bestFitPreview}
        accessibilityLabel="Apply best fit borders"
      />
    </View>
  );
}
