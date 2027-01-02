import type { PhotoTags } from './photo-tags';
import type { ScanDocument } from './scan-document';
import { tiffHeader, tiffPixels } from './tiff';

/** What a scan's file says about it, apart from its samples. */
export interface ScanFacts {
  width: number;
  height: number;
  dpi: number;
  scannerName: string;
}

/** Everything in a scan's TIFF before the samples. */
export function scanTiffHeader(
  { width, height, dpi, scannerName }: ScanFacts,
  tags?: PhotoTags
): Uint8Array<ArrayBuffer> {
  return tiffHeader({
    width,
    height,
    dpi,
    curve: 'linear',
    description: `Unprocessed ${scannerName} scan, linear light, 16-bit`,
    tags,
  });
}

/** A scan's own samples as a TIFF: a negative, in linear light. */
export function scanTiff({ image, scannerName, tags }: ScanDocument): Blob {
  const { width, height, dpi, rgb } = image;
  return new Blob(
    [
      scanTiffHeader({ width, height, dpi, scannerName }, tags),
      tiffPixels(rgb),
    ],
    { type: 'image/tiff' }
  );
}
