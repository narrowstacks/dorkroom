import { DEFAULT_METER_CALIBRATION_OFFSET } from '@dorkroom/logic';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

const storage = createMMKV({ id: 'dorkroom-light-meter' });
const IOS_KEY = 'calibrationOffsetStops';

/**
 * Where the offset is stored. It corrects one phone's camera. Android phones
 * differ far more than iPhones and a backup may be restored onto another model,
 * so there the model is part of the key.
 */
export function calibrationKey(os: string, model: string | undefined): string {
  return os === 'android' ? `${IOS_KEY}:${model ?? 'unknown'}` : IOS_KEY;
}

const KEY = calibrationKey(
  Platform.OS,
  Platform.OS === 'android' ? Platform.constants.Model : undefined
);

/** Reads the persisted calibration offset in stops, defaulting when unset/invalid. */
export function getCalibrationOffset(): number {
  const value = storage.getNumber(KEY);
  return value === undefined || !Number.isFinite(value)
    ? DEFAULT_METER_CALIBRATION_OFFSET
    : value;
}

/** Persists the calibration offset in stops. */
export function setCalibrationOffset(stops: number): void {
  storage.set(KEY, stops);
}
