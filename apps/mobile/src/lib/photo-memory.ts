// How large a photo the app decodes at once. Pure; `source-photo.android.ts`
// applies it.

const GIB = 1024 ** 3;

/** 8192 x 6144: the 50 MP of most phones, and the largest picture that fits the
 * 8192 pixel textures of weaker Android GPUs in one piece. */
export const SINGLE_TEXTURE_PIXELS = 8192 * 6144;

/**
 * The most pixels to work on, for a phone with this much memory.
 *
 * Exporting holds the decoded photo, its copy on the GPU and the finished
 * picture at once, 4 bytes a pixel each, plus about 200 MB of tiles. Phones sold
 * as 4 GB report 3.5 to 3.9 and stop an app well before 1 GB, so 24 MP (about
 * 0.5 GB) is their limit; 6 GB phones manage 50 MP (0.8 GB). Halving is the only
 * cheap way to shrink while decoding, so over the limit 48 and 50 MP become 12,
 * 108 becomes 27 and 200 becomes 50.
 */
export function workingPixelLimit(totalMemoryBytes: number): number {
  if (!(totalMemoryBytes > 4.5 * GIB)) return 24_000_000;
  if (totalMemoryBytes <= 6.5 * GIB) return SINGLE_TEXTURE_PIXELS;
  return 64_500_000;
}
