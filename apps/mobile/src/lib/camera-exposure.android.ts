// The Android side of `camera-exposure.ts`. vision-camera 5.1 reports 0 for ISO
// and exposure time there, so the values come from each frame's capture result,
// through the local module in `modules/dorkroom-camera`. The aperture is the
// lens's own, never an assumed one.
import type { CameraController } from 'react-native-vision-camera';
import type { BiasScale } from '@/components/negative-inverter/live-exposure';
import { type MeterSample, sampleFromSensor } from '@/lib/meter-reading';
import { loadDorkroomCamera } from '../../modules/dorkroom-camera';

const native = loadDorkroomCamera();

/** True when the module is missing or refused this camera: no reading will come. */
let unavailable = native === null;

/** CameraX drops a metered spot when the session stops. */
export const SPOT_SURVIVES_PAUSE = false;

export function startExposure(deviceId: string): void {
  if (!native) return;
  unavailable = false;
  native.startExposure(deviceId).catch((cause: unknown) => {
    unavailable = true;
    if (__DEV__) console.warn('Camera exposure is not available', cause);
  });
}

export function stopExposure(): void {
  native?.stopExposure();
}

/** CameraX counts exposure bias in compensation steps of the device's own size
 * (often 1/3 or 1/6 EV), not in EV. */
export function exposureBiasScale(deviceId: string): BiasScale | null {
  const step = native?.exposureStep(deviceId) ?? null;
  return step === null ? null : { evPerUnit: step, whole: true };
}

export function readExposure(
  _controller: CameraController | undefined
): MeterSample {
  if (!native || unavailable) return { kind: 'unreported' };
  return sampleFromSensor(native.latestExposure());
}
