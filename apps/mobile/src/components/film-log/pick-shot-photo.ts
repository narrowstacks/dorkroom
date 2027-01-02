import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import { savePhoto, shouldGrayscale } from '@/lib/film-log-photos';
import { gatePhotoPicker } from '@/lib/photo-picker-gate';
import type { FilmProcess, ShotPhoto } from '@/schemas/film-log.schema';

/**
 * Lets the user pick a library photo for a frame and saves the app's copy.
 * Undefined when they cancel, or when it could not be saved (a full disk, a
 * photo that cannot be read), which an alert says; the form keeps what it had.
 */
export async function pickShotPhoto(
  process: FilmProcess
): Promise<ShotPhoto | undefined> {
  try {
    const res = await gatePhotoPicker(() =>
      ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 })
    );
    const asset = res?.canceled ? undefined : res?.assets[0];
    if (!asset) return undefined;
    return await savePhoto(asset.uri, {
      source: 'library',
      width: asset.width ?? 0,
      height: asset.height ?? 0,
      grayscale: shouldGrayscale(process),
    });
  } catch (error) {
    if (__DEV__) console.warn('film-log: adding a photo failed', error);
    Alert.alert(
      'Photo not added',
      'Check that the device has free space, then choose the photo again.'
    );
    return undefined;
  }
}
