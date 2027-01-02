// Adds pictures to the phone's photo library. This is the iOS side, through
// expo-media-library; Android has its own file.
import * as MediaLibrary from 'expo-media-library';

/** What the library is called on this system, in a sentence. */
export const LIBRARY_NAME = 'Photos';

/**
 * Adds a file to Photos. Asks for add-only access, so the app never needs to
 * read the library to save to it. Resolves null when saved, or a message fit to
 * show when the person or the phone does not allow it; rejects when it failed.
 */
export async function saveToLibrary(uri: string): Promise<string | null> {
  const permission = await MediaLibrary.requestPermissionsAsync(true);
  if (!permission.granted) {
    return 'Photos access is off. Allow adding photos in Settings > Dorkroom.';
  }
  // Asset.create, not the legacy createAssetAsync, which throws unconditionally
  // since expo-media-library 57.
  await MediaLibrary.Asset.create(uri);
  return null;
}
