import { describe, expect, it } from 'vitest';
import {
  STANDARD_APERTURES,
  STANDARD_SHUTTER_SPEEDS,
} from '../../constants/camera-exposure-defaults';
import { calculateEV } from '../../utils/camera-exposure-calculations';
import {
  evFromCameraReading,
  evFromSensorExposure,
  smoothEv,
  snapToStandardStop,
} from '../../utils/light-meter';

describe('evFromCameraReading', () => {
  it('matches calculateEV plus the calibration offset', () => {
    // f/1.8, 1/60s, ISO 100 with no offset.
    const expected = calculateEV(1.8, 1 / 60, 100);
    expect(evFromCameraReading(1 / 60, 100, 1.8, 0)).toBeCloseTo(expected, 6);
  });

  it('adds the calibration offset in stops', () => {
    const base = evFromCameraReading(1 / 60, 100, 1.8, 0);
    expect(evFromCameraReading(1 / 60, 100, 1.8, 1)).toBeCloseTo(base + 1, 6);
    expect(evFromCameraReading(1 / 60, 100, 1.8, -0.5)).toBeCloseTo(
      base - 0.5,
      6
    );
  });

  it('returns NaN for non-positive or non-finite readings', () => {
    expect(evFromCameraReading(0, 100, 1.8, 0)).toBeNaN();
    expect(evFromCameraReading(1 / 60, 0, 1.8, 0)).toBeNaN();
    expect(evFromCameraReading(Number.NaN, 100, 1.8, 0)).toBeNaN();
    expect(
      evFromCameraReading(1 / 60, Number.POSITIVE_INFINITY, 1.8, 0)
    ).toBeNaN();
  });

  it('returns NaN for an invalid aperture or calibration offset', () => {
    expect(evFromCameraReading(1 / 60, 100, 0, 0)).toBeNaN();
    expect(evFromCameraReading(1 / 60, 100, Number.NaN, 0)).toBeNaN();
    expect(
      evFromCameraReading(1 / 60, 100, 1.8, Number.POSITIVE_INFINITY)
    ).toBeNaN();
  });
});

// Worked by hand from EV = log2(N^2 / t) - log2(ISO / 100).
describe('evFromSensorExposure', () => {
  it('reads f/2, 1/64 s, ISO 100 as EV 8', () => {
    // N^2 / t = 4 * 64 = 256 = 2^8, and log2(100 / 100) = 0.
    expect(
      evFromSensorExposure({
        exposureTimeNs: 15_625_000,
        sensitivity: 100,
        postRawBoost: 100,
        aperture: 2,
      })
    ).toBeCloseTo(8, 9);
  });

  it('takes two stops off at ISO 400', () => {
    // 8 - log2(4) = 6.
    expect(
      evFromSensorExposure({
        exposureTimeNs: 15_625_000,
        sensitivity: 400,
        postRawBoost: 100,
        aperture: 2,
      })
    ).toBeCloseTo(6, 9);
  });

  it('counts the boost added after the sensor as ISO', () => {
    // ISO 200 boosted to 200% is ISO 400: 8 - 2 = 6.
    expect(
      evFromSensorExposure({
        exposureTimeNs: 15_625_000,
        sensitivity: 200,
        postRawBoost: 200,
        aperture: 2,
      })
    ).toBeCloseTo(6, 9);
  });

  it('takes a missing boost as none', () => {
    expect(
      evFromSensorExposure({
        exposureTimeNs: 15_625_000,
        sensitivity: 100,
        postRawBoost: null,
        aperture: 2,
      })
    ).toBeCloseTo(8, 9);
  });

  it('reads a phone in an ordinary room: f/1.8, 1/120 s, ISO 50', () => {
    // 1.8^2 * 120 = 388.8; log2(388.8) = 8.6029; log2(50 / 100) = -1.
    expect(
      evFromSensorExposure({
        exposureTimeNs: 8_333_333,
        sensitivity: 50,
        postRawBoost: 100,
        aperture: 1.8,
      })
    ).toBeCloseTo(9.6029, 3);
  });

  it('reads sunny 16 (f/16, 1/125 s, ISO 100) as EV 15', () => {
    // 256 * 125 = 32000; log2(32000) = 14.966.
    expect(
      evFromSensorExposure({
        exposureTimeNs: 8_000_000,
        sensitivity: 100,
        postRawBoost: 100,
        aperture: 16,
      })
    ).toBeCloseTo(14.966, 3);
  });

  it.each(['exposureTimeNs', 'sensitivity', 'aperture'] as const)(
    'gives no reading without %s',
    (key) => {
      const reading = {
        exposureTimeNs: 15_625_000,
        sensitivity: 100,
        postRawBoost: 100,
        aperture: 2,
      };
      expect(evFromSensorExposure({ ...reading, [key]: null })).toBeNaN();
      expect(evFromSensorExposure({ ...reading, [key]: 0 })).toBeNaN();
    }
  );
});

describe('smoothEv', () => {
  it('returns the median of an odd-length sample set', () => {
    expect(smoothEv([10, 12, 11])).toBe(11);
  });

  it('averages the two middle values for an even-length set', () => {
    expect(smoothEv([10, 12, 11, 13])).toBe(11.5);
  });

  it('ignores non-finite samples', () => {
    expect(smoothEv([10, Number.NaN, 12, Number.POSITIVE_INFINITY, 11])).toBe(
      11
    );
  });

  it('returns NaN when there are no finite samples', () => {
    expect(smoothEv([])).toBeNaN();
    expect(smoothEv([Number.NaN])).toBeNaN();
  });
});

describe('snapToStandardStop', () => {
  it('snaps a near-standard shutter to the obvious nearest value', () => {
    // 1/247s is essentially 1/250s — nearest wins, not 1/125.
    const snapped = snapToStandardStop(1 / 247, STANDARD_SHUTTER_SPEEDS, true);
    expect(snapped.standard.label).toBe('1/250');
    // 1/250 is a touch faster than 1/247, so it slightly under-exposes.
    expect(snapped.stopError).toBeLessThan(0);
    expect(snapped.stopError).toBeCloseTo(-0.017, 2);
  });

  it('returns an exact standard shutter with zero error', () => {
    const snapped = snapToStandardStop(1 / 125, STANDARD_SHUTTER_SPEEDS, true);
    expect(snapped.standard.label).toBe('1/125');
    expect(snapped.stopError).toBeCloseTo(0, 6);
  });

  it('rounds a half-stop shutter tie toward more exposure (slower)', () => {
    // Geometric mean of 1/125 and 1/250 is the exact half-stop midpoint;
    // the brighter choice is the slower 1/125, +0.5 stop over.
    const midpoint = 1 / Math.sqrt(125 * 250);
    const snapped = snapToStandardStop(midpoint, STANDARD_SHUTTER_SPEEDS, true);
    expect(snapped.standard.label).toBe('1/125');
    expect(snapped.stopError).toBeCloseTo(0.5, 5);
  });

  it('snaps a near-standard aperture to the nearest value', () => {
    expect(
      snapToStandardStop(7.8, STANDARD_APERTURES, false).standard.label
    ).toBe('f/8');
  });

  it('rounds a half-stop aperture tie toward more exposure (wider)', () => {
    // Geometric mean of f/5.6 and f/8 is the half-stop midpoint;
    // the brighter choice is the wider f/5.6, ~+0.5 stop over.
    const midpoint = Math.sqrt(5.6 * 8);
    const snapped = snapToStandardStop(midpoint, STANDARD_APERTURES, false);
    expect(snapped.standard.label).toBe('f/5.6');
    expect(snapped.stopError).toBeCloseTo(0.515, 2);
  });

  it('reports zero error for invalid input', () => {
    expect(
      snapToStandardStop(Number.NaN, STANDARD_APERTURES, false).stopError
    ).toBe(0);
  });
});
