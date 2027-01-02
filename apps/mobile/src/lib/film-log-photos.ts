// Owns the on-disk photo files for film-log shots. Files live under
// documentDirectory/film-log/; callers store only the bare filename. The Skia
// grayscale pass is isolated in toGrayscale so the rest stays Skia-free and the
// later databack imprint can reuse the same plumbing.
import { ImageFormat, Skia } from '@shopify/react-native-skia';
import * as FileSystem from 'expo-file-system/legacy';
import { generateId } from '@/lib/id';
import { prepareSourcePhoto } from '@/lib/source-photo';
import type { FilmProcess, ShotPhoto } from '@/schemas/film-log.schema';

/**
 * The folder film-log photos live in. Throws where the app has no document
 * folder, so only a photo action fails there, never the import of this file.
 */
export function photoDir(): string {
  if (!FileSystem.documentDirectory) {
    throw new Error('expo-file-system documentDirectory unavailable');
  }
  return `${FileSystem.documentDirectory}film-log/`;
}

/** Where a stored photo is. Safe to call while rendering: without a document
 * folder it gives an empty uri, which shows as a missing photo. */
export function photoUri(fileName: string): string {
  return FileSystem.documentDirectory ? `${photoDir()}${fileName}` : '';
}

export function shouldGrayscale(process: FilmProcess): boolean {
  return process === 'bw';
}

export async function ensurePhotoDir(): Promise<void> {
  const dir = photoDir();
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
}

// Luminance grayscale (Rec. 601) color matrix.
const GRAYSCALE_MATRIX = [
  0.299, 0.587, 0.114, 0, 0, 0.299, 0.587, 0.114, 0, 0, 0.299, 0.587, 0.114, 0,
  0, 0, 0, 0, 1, 0,
];

/** Desaturate the image at sourceUri and write a new temp JPEG; returns its uri. */
export async function toGrayscale(sourceUri: string): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(sourceUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const data = Skia.Data.fromBase64(base64);
  const image = Skia.Image.MakeImageFromEncoded(data);
  if (!image) throw new Error('Could not decode image for grayscale');
  const width = image.width();
  const height = image.height();
  const surface = Skia.Surface.MakeOffscreen(width, height);
  if (!surface) throw new Error('Could not create Skia surface');
  const paint = Skia.Paint();
  paint.setColorFilter(Skia.ColorFilter.MakeMatrix(GRAYSCALE_MATRIX));
  surface.getCanvas().drawImage(image, 0, 0, paint);
  surface.flush();
  const snapshot = surface.makeImageSnapshot();
  const outBase64 = snapshot.encodeToBase64(ImageFormat.JPEG, 90);
  const outUri = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}grayscale-${generateId()}.jpg`;
  await FileSystem.writeAsStringAsync(outUri, outBase64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return outUri;
}

export async function savePhoto(
  sourceUri: string,
  opts: {
    source: 'meter' | 'library';
    width: number;
    height: number;
    grayscale: boolean;
  }
): Promise<ShotPhoto> {
  await ensurePhotoDir();
  const fileName = `${generateId()}.jpg`;
  const dest = `${photoDir()}${fileName}`;
  // A format or size this phone's Skia cannot take becomes a JPEG it can. When
  // that fails the original is kept, like a failed conversion below.
  const source = await prepareSourcePhoto(sourceUri, {
    size: opts.grayscale ? 'texture' : 'keep',
  }).catch(() => ({ uri: sourceUri, release: () => undefined }));
  // Convert to grayscale for B&W rolls; if the source can't be decoded (e.g. an
  // unexpected format), fall back to the original in colour rather than failing
  // the whole capture.
  let from = source.uri;
  // The grayscale pass writes a temp JPEG that copyAsync duplicates into
  // the photo folder; track it so we can delete the temp after the copy.
  let tempGrayscale: string | undefined;
  let grayscaleApplied = false;
  if (opts.grayscale) {
    try {
      from = await toGrayscale(source.uri);
      tempGrayscale = from;
      grayscaleApplied = true;
    } catch (error) {
      console.warn(
        'film-log: grayscale conversion failed, saving colour',
        error
      );
      // In colour there is no reason to keep a smaller copy.
      from = sourceUri;
    }
  }
  try {
    await FileSystem.copyAsync({ from, to: dest });
  } finally {
    source.release();
    if (tempGrayscale) await deletePhotoFileAt(tempGrayscale);
  }
  return {
    fileName,
    width: opts.width,
    height: opts.height,
    capturedAt: new Date().toISOString(),
    source: opts.source,
    grayscale: grayscaleApplied,
  };
}

/** Best-effort delete of a file at an absolute uri; never throws. */
async function deletePhotoFileAt(uri: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Best-effort; a missing file must never block a data mutation.
  }
}

export async function deletePhotoFile(fileName: string): Promise<void> {
  if (!FileSystem.documentDirectory) return;
  await deletePhotoFileAt(photoUri(fileName));
}
