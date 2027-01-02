import type { ScanDocument } from './scan-document';
import { tiffHeader, tiffPixels } from './tiff';

/** A scan's own samples as a TIFF: a negative, in linear light. */
export function scanTiff({ image, scannerName }: ScanDocument): Blob {
  const { width, height, dpi, rgb } = image;
  return new Blob(
    [
      tiffHeader({
        width,
        height,
        dpi,
        curve: 'linear',
        description: `Unprocessed ${scannerName} scan, linear light, 16-bit`,
      }),
      tiffPixels(rgb),
    ],
    { type: 'image/tiff' }
  );
}
