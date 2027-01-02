import { METER_EV_SAMPLE_WINDOW, smoothEv } from '@dorkroom/logic';
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { CameraRef } from 'react-native-vision-camera';
import {
  type CameraAccess,
  useCameraAccess,
  useCameraInFront,
} from '@/hooks/use-camera-access';
import {
  readExposure,
  SPOT_SURVIVES_PAUSE,
  startExposure,
  stopExposure,
} from '@/lib/camera-exposure';
import {
  countMiss,
  type MeterStatus,
  meterStatus,
  NO_MISSES,
} from '@/lib/meter-reading';

const POLL_MS = 250;

interface Point {
  x: number;
  y: number;
}

export interface CameraMeter {
  access: CameraAccess;
  /** The camera should run: this screen and the app are in front. */
  isActive: boolean;
  cameraRef: RefObject<CameraRef | null>;
  ev: number | null;
  /** Why there is no EV, when there is none. */
  status: MeterStatus;
  /** Meters one point of the preview and holds it. Resolves false when this
   * camera could not, true otherwise (also when a newer tap took over). */
  meterAtPoint: (point: Point) => Promise<boolean>;
  unlock: () => void;
  onPreviewStarted: () => void;
}

/**
 * Polls the exposure the camera chose, smooths the EV, and exposes a
 * tap-to-meter lock. Returns EV at ISO 100 for the pure solver, or null with a
 * status while there is no real reading.
 */
export const useCameraMeter = (calibrationOffset: number): CameraMeter => {
  const access = useCameraAccess();
  const inFront = useCameraInFront();
  const isActive = inFront && access.hasPermission;
  const deviceId = access.device?.id;
  const cameraRef = useRef<CameraRef | null>(null);
  // Uncalibrated: the offset is added when shown, so a calibration change takes
  // effect at once without mixing samples made under the old one.
  const [reading, setReading] = useState<{
    rawEv: number | null;
    status: MeterStatus;
  }>({ rawEv: null, status: 'starting' });

  useEffect(() => {
    if (!isActive || deviceId === undefined) return;
    // Nothing from before a pause counts: the scene may have changed.
    let samples: number[] = [];
    let misses = NO_MISSES;
    startExposure(deviceId);
    const id = setInterval(() => {
      const sample = readExposure(cameraRef.current?.controller);
      const ev = sample.kind === 'ev' ? sample.ev : Number.NaN;
      samples = [...samples, ev].slice(-METER_EV_SAMPLE_WINDOW);
      misses = countMiss(misses, sample);
      const smoothed = smoothEv(samples);
      const rawEv = Number.isFinite(smoothed) ? smoothed : null;
      const status = meterStatus(rawEv !== null, misses);
      setReading((prev) =>
        prev.rawEv === rawEv && prev.status === status
          ? prev
          : { rawEv, status }
      );
    }, POLL_MS);
    return () => {
      clearInterval(id);
      stopExposure();
      setReading({ rawEv: null, status: 'starting' });
    };
  }, [isActive, deviceId]);

  // The chosen spot and whether the camera holds it, to lock it once the camera
  // is up or again after a pause; and the number of the last request, so a
  // cancelled older one is not taken for a failure.
  const spot = useRef<{ point: Point; held: boolean } | null>(null);
  const request = useRef(0);

  const meterAtPoint = useCallback(async (point: Point): Promise<boolean> => {
    const camera = cameraRef.current;
    const mine = ++request.current;
    spot.current = { point, held: false };
    // Tapped before the camera was up: `onPreviewStarted` locks it.
    if (!camera?.controller) return true;
    try {
      if (!camera.controller.device.supportsExposureMetering) {
        throw new Error('This camera cannot meter a point');
      }
      // Exposure only, locked on the tapped point until reset.
      await camera.focusTo(point, {
        modes: ['AE'],
        adaptiveness: 'locked',
        autoResetAfter: null,
      });
      if (mine === request.current) spot.current = { point, held: true };
      return true;
    } catch {
      if (mine !== request.current) return true;
      spot.current = null;
      return false;
    }
  }, []);

  const unlock = useCallback(() => {
    request.current += 1;
    spot.current = null;
    // Back to whole-frame auto-exposure, so the EV follows the scene again.
    // Where that is unsupported, nothing was locked either.
    cameraRef.current?.controller?.resetFocus().catch(() => undefined);
  }, []);

  const onPreviewStarted = useCallback(() => {
    const current = spot.current;
    if (!current || (current.held && SPOT_SURVIVES_PAUSE)) return;
    void meterAtPoint(current.point);
  }, [meterAtPoint]);

  return {
    access,
    isActive,
    cameraRef,
    ev: reading.rawEv === null ? null : reading.rawEv + calibrationOffset,
    status: reading.status,
    meterAtPoint,
    unlock,
    onPreviewStarted,
  };
};
