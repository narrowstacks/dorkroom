// Where the meter gets the exposure the camera chose. This is the iOS side:
// vision-camera reports it on the controller. Android has its own file.
import { DEFAULT_METER_APERTURE, evFromCameraReading } from '@dorkroom/logic';
import type { CameraController } from 'react-native-vision-camera';
import {
  BIAS_IN_EV,
  type BiasScale,
} from '@/components/negative-inverter/live-exposure';
import type { MeterSample } from '@/lib/meter-reading';

/** A metered spot stays locked when the camera pauses and resumes. */
export const SPOT_SURVIVES_PAUSE = true;

/** Starts reading the camera with this device id. iOS has nothing to start. */
export function startExposure(_deviceId: string): void {}

export function stopExposure(): void {}

/** How the device counts `exposureBias`, or null when it has none. */
export function exposureBiasScale(_deviceId: string): BiasScale | null {
  return BIAS_IN_EV;
}

/** The exposure now. iPhone main lenses have one fixed aperture; the assumed
 * f-number is part of every stored calibration, so it does not change. */
export function readExposure(
  controller: CameraController | undefined
): MeterSample {
  if (!controller) return { kind: 'none' };
  const ev = evFromCameraReading(
    controller.exposureDuration,
    controller.iso,
    DEFAULT_METER_APERTURE,
    0
  );
  return Number.isFinite(ev) ? { kind: 'ev', ev } : { kind: 'none' };
}
