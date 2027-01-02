import { Text, useWindowDimensions, View } from 'react-native';
import { BottomSheet } from '@/components/bottom-sheet';
import { MeterStepper } from '@/components/meter/meter-stepper';
import { ToggleRow } from '@/components/toggle-row';
import { isLargeTextScale } from '@/lib/dynamic-type';
import { useLinkFilmLog } from '@/lib/meter-film-log-link';

const CALIBRATION_STEP = 0.1;

interface MeterSettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  calibrationOffset: number;
  onCalibrationChange: (delta: number) => void;
}

/**
 * Meter-specific settings, shown as a bottom-sheet popup from the meter screen's
 * top-left gear. Holds calibration — moved out of the always-on top-right
 * stepper so a set-once value no longer occupies premium camera real estate.
 */
export function MeterSettingsSheet({
  visible,
  onClose,
  calibrationOffset,
  onCalibrationChange,
}: MeterSettingsSheetProps) {
  const [linkFilmLog, setLinkFilmLog] = useLinkFilmLog();
  const stacked = isLargeTextScale(useWindowDimensions().fontScale);
  const calLabel = `${calibrationOffset > 0 ? '+' : ''}${calibrationOffset.toFixed(1)} EV`;
  return (
    <BottomSheet visible={visible} title="Meter settings" onClose={onClose}>
      <View className="gap-3">
        <View className="gap-1.5">
          <ToggleRow
            label="Link to film log"
            value={linkFilmLog}
            onChange={setLinkFilmLog}
          />
          <Text className="px-1 text-xs text-ink-50">
            Show the roll in the camera and EI lock, pin ISO to the roll's EI,
            and log shots from the shutter. Turn off for a clean, standalone
            meter.
          </Text>
        </View>

        <View
          className={`rounded-xl border-hw border-line bg-surface-dim px-4 py-3 ${
            stacked
              ? 'items-start gap-3'
              : 'flex-row items-center justify-between'
          }`}
        >
          <View className={stacked ? undefined : 'flex-1 pr-3'}>
            <Text className="text-base text-white">Calibration</Text>
            <Text className="text-xs text-ink-50">
              Offset every reading to match a reference meter.
            </Text>
          </View>
          <MeterStepper
            label={calLabel}
            onDecrement={() => onCalibrationChange(-CALIBRATION_STEP)}
            onIncrement={() => onCalibrationChange(CALIBRATION_STEP)}
            decrementLabel="Lower calibration"
            incrementLabel="Raise calibration"
          />
        </View>
      </View>
    </BottomSheet>
  );
}
