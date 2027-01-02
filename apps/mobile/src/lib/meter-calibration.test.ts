import { DEFAULT_METER_CALIBRATION_OFFSET } from '@dorkroom/logic';
import { describe, expect, it } from 'vitest';
import {
  calibrationKey,
  getCalibrationOffset,
  setCalibrationOffset,
} from './meter-calibration';

describe('calibrationKey', () => {
  it('never changes on iOS, where offsets are already stored', () => {
    expect(calibrationKey('ios', undefined)).toBe('calibrationOffsetStops');
  });

  it('is separate for each Android phone model', () => {
    expect(calibrationKey('android', 'Pixel 9')).toBe(
      'calibrationOffsetStops:Pixel 9'
    );
    expect(calibrationKey('android', 'Pixel 9')).not.toBe(
      calibrationKey('android', 'SM-S921B')
    );
  });
});

describe('the stored offset', () => {
  it('defaults until it is set, then keeps what was set', () => {
    expect(getCalibrationOffset()).toBe(DEFAULT_METER_CALIBRATION_OFFSET);
    setCalibrationOffset(-0.3);
    expect(getCalibrationOffset()).toBe(-0.3);
  });
});
