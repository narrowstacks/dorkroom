import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  type CameraDevice,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';

/** How long the camera list may take before "no camera" is believed. */
const NO_CAMERA_AFTER_MS = 2000;

export interface CameraAccess {
  device: CameraDevice | undefined;
  /** No back camera turned up. False while the phone is still listing them. */
  noCamera: boolean;
  hasPermission: boolean;
  /** False once the system will not ask again (after the first denial on iOS,
   * the second on Android): only Settings can turn the camera on. */
  canRequestPermission: boolean;
  requestPermission: () => void;
}

/**
 * The back camera and the permission for it. Asks for the camera once when the
 * screen opens; after that only `requestPermission` (a button) asks again, so a
 * refusal is never met with the same dialog.
 */
export function useCameraAccess(): CameraAccess {
  const isFocused = useIsFocused();
  const {
    hasPermission,
    canRequestPermission,
    requestPermission: request,
  } = useCameraPermission();
  const device = useCameraDevice('back');
  const missing = device === undefined;

  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!missing) return;
    const id = setTimeout(() => setWaited(true), NO_CAMERA_AFTER_MS);
    return () => clearTimeout(id);
  }, [missing]);

  const requestPermission = useCallback(() => {
    // It rejects when the screen went away while the dialog was up; the status
    // is read again when the app is next active.
    request().catch(() => undefined);
  }, [request]);

  const asked = useRef(false);
  useEffect(() => {
    if (!isFocused || hasPermission || !canRequestPermission) return;
    if (asked.current) return;
    asked.current = true;
    requestPermission();
  }, [isFocused, hasPermission, canRequestPermission, requestPermission]);

  return {
    device,
    noCamera: missing && waited,
    hasPermission,
    canRequestPermission,
    requestPermission,
  };
}

/** True while this screen is the one showing and the app is not in the
 * background: the only time the camera should run. */
export function useCameraInFront(): boolean {
  const isFocused = useIsFocused();
  const [background, setBackground] = useState(
    () => AppState.currentState === 'background'
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) =>
      // 'inactive' is Control Center or a dialog over the app: the camera stays
      // on, or it would restart each time.
      setBackground(next === 'background')
    );
    return () => subscription.remove();
  }, []);
  return isFocused && !background;
}
