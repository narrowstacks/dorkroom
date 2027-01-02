// The JS face of the local Expo module in ./android. Android only: on iOS
// vision-camera reports exposure itself and expo-media-library saves without
// extra permissions. Import it through the adapters in `src/lib`
// (`camera-exposure`, `source-photo`, `save-to-library`), which say what
// happens when the native module is missing.
import { requireOptionalNativeModule } from 'expo';

/** The exposure of the newest camera frame. A value the camera left out is null. */
export interface NativeExposure {
  exposureTimeNs: number | null;
  /** SENSOR_SENSITIVITY, an ISO value. */
  sensitivity: number | null;
  /** CONTROL_POST_RAW_SENSITIVITY_BOOST: 100 is none, 200 doubles the ISO. */
  postRawBoost: number | null;
  /** f-number. */
  aperture: number | null;
  /** Milliseconds since the frame's result arrived. */
  ageMs: number;
}

export interface PreparedImage {
  /** The file to read: the given one, or a new temporary JPEG. */
  uri: string;
  /** Pixel count of the given file. */
  originalPixels: number;
  /** True when `uri` is a new temporary file, which the caller deletes. */
  temporary: boolean;
}

export interface DorkroomCameraModule {
  /** Starts listening to the camera with this camera2 id. Rejects when it is unknown. */
  startExposure(cameraId: string): Promise<void>;
  stopExposure(): void;
  /** The newest frame's exposure, or null when no frame has arrived since the start. */
  latestExposure(): NativeExposure | null;
  /** EV per exposure compensation step, or null when the camera has none. */
  exposureStep(cameraId: string): number | null;
  /** The phone's memory in bytes. */
  totalMemory(): number;
  /**
   * Makes a photo safe to decode: one that is over `maxPixels`, or in a format
   * Skia cannot read (HEIC), becomes a smaller upright JPEG in the cache folder.
   */
  prepareImage(uri: string, maxPixels: number): Promise<PreparedImage>;
  /** Adds a JPEG or PNG file to Pictures/Dorkroom. Needs Android 10 or later. */
  saveImage(uri: string): Promise<void>;
}

/** The native module, or null when this build does not include it. */
export function loadDorkroomCamera(): DorkroomCameraModule | null {
  return requireOptionalNativeModule<DorkroomCameraModule>('DorkroomCamera');
}
