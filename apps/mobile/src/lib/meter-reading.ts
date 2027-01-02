// What one look at the camera's exposure told the meter, and what the screen
// says while there is no number. Pure, so the rule "never a made-up EV" is
// tested; the cameras are read in `camera-exposure.ts` (iOS) and
// `camera-exposure.android.ts`.
import { evFromSensorExposure, type SensorExposure } from '@dorkroom/logic';

export type MeterSample =
  /** EV at ISO 100, before calibration. */
  | { kind: 'ev'; ev: number }
  /** No frame yet, or none lately. */
  | { kind: 'none' }
  /** Frames arrive, but the camera does not say how they were exposed. */
  | { kind: 'unreported' };

/** A reading older than this is from before a stop, not from the scene now. */
export const STALE_READING_MS = 1500;

/** An Android frame's exposure as a sample. */
export function sampleFromSensor(
  reading: (SensorExposure & { ageMs: number }) | null
): MeterSample {
  if (reading === null || reading.ageMs > STALE_READING_MS) {
    return { kind: 'none' };
  }
  const ev = evFromSensorExposure(reading);
  return Number.isFinite(ev) ? { kind: 'ev', ev } : { kind: 'unreported' };
}

export type MeterStatus =
  /** Just opened or resumed: too early to say anything. */
  | 'starting'
  /** Still waiting for the first reading. */
  | 'reading'
  /** There is an EV. */
  | 'live'
  /** The camera does not report its exposure; waiting will not help. */
  | 'unreported'
  /** Nothing came from the camera for a long time. */
  | 'silent';

/** Consecutive polls without an EV, and how many of them were frames without
 * an exposure. */
export interface MeterMisses {
  total: number;
  unreported: number;
}

export const NO_MISSES: MeterMisses = { total: 0, unreported: 0 };

export function countMiss(
  misses: MeterMisses,
  sample: MeterSample
): MeterMisses {
  if (sample.kind === 'ev') return NO_MISSES;
  return {
    total: misses.total + 1,
    unreported: misses.unreported + (sample.kind === 'unreported' ? 1 : 0),
  };
}

/** At the meter's four polls a second: one second, then two, then six. The
 * first frames of a session may lack values that later ones have. */
const SAY_READING_AFTER = 4;
const UNREPORTED_AFTER = 8;
const SILENT_AFTER = 24;

export function meterStatus(hasEv: boolean, misses: MeterMisses): MeterStatus {
  if (hasEv) return 'live';
  if (misses.unreported >= UNREPORTED_AFTER) return 'unreported';
  if (misses.total >= SILENT_AFTER) return 'silent';
  return misses.total >= SAY_READING_AFTER ? 'reading' : 'starting';
}

/** The line under the readout, or null when there is nothing to say. Short:
 * it has one line. */
export function meterStatusText(status: MeterStatus): string | null {
  switch (status) {
    case 'reading':
      return 'Reading the light...';
    case 'unreported':
      return 'This camera does not report its exposure';
    case 'silent':
      return 'No reading. Close the meter and open it again';
    default:
      return null;
  }
}
