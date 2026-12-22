import {
  DEFAULT_METER_APERTURE,
  evFromCameraReading,
  METER_EV_SAMPLE_WINDOW,
  smoothEv,
} from '@dorkroom/logic';
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  type CameraRef,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';

const POLL_MS = 250;

export interface CameraMeter {
  device: ReturnType<typeof useCameraDevice>;
  hasPermission: boolean;
  /** False once access was denied: iOS will not ask again, only Settings can
   * turn it on. */
  canRequestPermission: boolean;
  requestPermission: () => Promise<boolean>;
  cameraRef: RefObject<CameraRef | null>;
  ev: number | null;
  meterAtPoint: (point: { x: number; y: number }) => Promise<void>;
  unlock: () => Promise<void>;
  onInitialized: () => void;
}

/**
 * Polls the camera's auto-exposure (exposureDuration + iso), smooths the EV, and
 * exposes a tap-to-meter lock. Returns EV at ISO 100 for the pure solver.
 */
export const useCameraMeter = (calibrationOffset: number): CameraMeter => {
  const { hasPermission, canRequestPermission, requestPermission } =
    useCameraPermission();
  const device = useCameraDevice('back');
  const cameraRef = useRef<CameraRef | null>(null);
  // Raw (uncalibrated) EV samples; the offset is applied at display time so a
  // calibration change takes effect immediately without mixing samples that were
  // computed under the old offset.
  const samplesRef = useRef<number[]>([]);
  const offsetRef = useRef(calibrationOffset);
  const initializedRef = useRef(false);
  const [ev, setEv] = useState<number | null>(null);

  useEffect(() => {
    offsetRef.current = calibrationOffset;
  }, [calibrationOffset]);

  const readRawEv = useCallback((): number => {
    const controller = cameraRef.current?.controller;
    if (controller == null) return Number.NaN;
    return evFromCameraReading(
      controller.exposureDuration,
      controller.iso,
      DEFAULT_METER_APERTURE,
      0
    );
  }, []);

  const onInitialized = useCallback(() => {
    initializedRef.current = true;
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (!initializedRef.current) return;
      const buffer = samplesRef.current;
      buffer.push(readRawEv());
      if (buffer.length > METER_EV_SAMPLE_WINDOW) buffer.shift();
      const smoothed = smoothEv(buffer);
      setEv(Number.isFinite(smoothed) ? smoothed + offsetRef.current : null);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [readRawEv]);

  const meterAtPoint = useCallback(async (point: { x: number; y: number }) => {
    const camera = cameraRef.current;
    if (camera == null) return;
    try {
      // AE-only spot metering at the tapped point, locked (frozen) until reset.
      await camera.focusTo(point, {
        modes: ['AE'],
        adaptiveness: 'locked',
        autoResetAfter: null,
      });
    } catch {
      // Metering not supported here; leave the reading live.
    }
  }, []);

  const unlock = useCallback(async () => {
    const camera = cameraRef.current;
    try {
      // Reset to continuous whole-frame (matrix/evaluative) auto-exposure so EV
      // tracks the scene live again.
      await camera?.controller?.resetFocus();
    } catch {
      // resetFocus unsupported; the next tap will re-meter regardless.
    }
  }, []);

  return {
    device,
    hasPermission,
    canRequestPermission,
    requestPermission,
    cameraRef,
    ev,
    meterAtPoint,
    unlock,
    onInitialized,
  };
};
