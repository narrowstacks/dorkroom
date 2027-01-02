// The Android side of `save-to-library.ts`. An app adds its own pictures to the
// shared Pictures folder without any permission from Android 10 on, through the
// local module in `modules/dorkroom-camera`. Before that it would need access to
// all shared storage, which Dorkroom never asks for (see `blockedPermissions` in
// app.json), so sharing is the way out there.
import { Platform } from 'react-native';
import { loadDorkroomCamera } from '../../modules/dorkroom-camera';

const ANDROID_10 = 29;

/** What the library is called on this system, in a sentence. */
export const LIBRARY_NAME = 'your gallery';

/** Adds a file to Pictures/Dorkroom, which every gallery app shows. Resolves
 * null when saved, or a message fit to show when this phone cannot; rejects
 * when it failed. */
export async function saveToLibrary(uri: string): Promise<string | null> {
  if (Number(Platform.Version) < ANDROID_10) {
    return 'Saving needs Android 10 or later. Use Share instead.';
  }
  const native = loadDorkroomCamera();
  if (!native) throw new Error('This build lacks the DorkroomCamera module');
  await native.saveImage(uri);
  return null;
}
