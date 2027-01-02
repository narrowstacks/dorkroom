// The Android side of `source-photo.ts`. The picker hands over the original
// file there: HEIC, which Skia's build cannot decode, or up to 200 MP, which
// would run a small phone out of memory. The platform's own decoder makes a JPEG
// Skia can hold (`prepareImage` in `modules/dorkroom-camera`).
import { File } from 'expo-file-system';
import { SINGLE_TEXTURE_PIXELS, workingPixelLimit } from '@/lib/photo-memory';
import type { SourcePhoto, SourcePhotoOptions } from '@/lib/source-photo';
import {
  type DorkroomCameraModule,
  loadDorkroomCamera,
} from '../../modules/dorkroom-camera';

/** More pixels than any photo has. */
const NO_LIMIT = 1e12;

function pixelLimit(
  native: DorkroomCameraModule,
  size: SourcePhotoOptions['size']
): number {
  if (size === 'keep') return NO_LIMIT;
  const work = workingPixelLimit(native.totalMemory());
  return size === 'texture' ? Math.min(work, SINGLE_TEXTURE_PIXELS) : work;
}

/** Rejects when the file is not a photo or does not fit in memory. */
export async function prepareSourcePhoto(
  uri: string,
  options: SourcePhotoOptions
): Promise<SourcePhoto> {
  const native = loadDorkroomCamera();
  // A dev client without the module: most photos still open.
  if (!native) return { uri, release: () => undefined };
  const limit = pixelLimit(native, options.size);
  const prepared = await native.prepareImage(uri, limit);
  return {
    uri: prepared.uri,
    reducedFrom:
      prepared.originalPixels > limit ? prepared.originalPixels : undefined,
    release: () => {
      if (!prepared.temporary) return;
      try {
        new File(prepared.uri).delete();
      } catch {
        // It is in the cache folder, which the system clears.
      }
    },
  };
}
