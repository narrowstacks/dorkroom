import {
  createLinear16Inverter,
  DEFAULT_EXPORT_LIMITS,
  type ExportLimits,
  type InversionCoefficients,
  type PixelRect,
  planExportSize,
} from '@dorkroom/logic';
import type { ScanDocument } from '../../lib/scan/scan-document';
import {
  nextTask,
  PIXELS_PER_STEP,
  readRegion,
} from '../../lib/scan/scan-pixels';
import { tiffHeader, tiffPixels } from '../../lib/scan/tiff';
import { releaseCanvas } from './decode-image';
import {
  canvasToBlob,
  checkAborted,
  type ExportFormat,
  type ExportResult,
} from './export-positive';
import { DITHER_AMOUNT, orderedDither } from './inversion-shader';

export interface ScanExportRequest {
  scan: ScanDocument;
  /** Region of the scan to export, in scan pixels. */
  region: PixelRect;
  coefficients: InversionCoefficients;
  format: ExportFormat;
  /** Canvas limits, for the formats a canvas encodes. */
  limits?: ExportLimits;
  /** Called after each band of rows with the fraction done, 0..1. */
  onProgress?: (fraction: number) => void;
  /** Stops the export between bands, as for photos. */
  signal?: AbortSignal;
}

/** A TIFF has no canvas behind it, so nothing caps its size. */
const NO_LIMITS: ExportLimits = {
  maxPixels: Number.POSITIVE_INFINITY,
  maxSide: Number.POSITIVE_INFINITY,
};

/**
 * Render the positive from a scan's own 16-bit samples and encode it.
 *
 * Every pixel goes through the reference inversion at 16 bits. TIFF stores
 * that result as it is; JPEG and PNG round it to 8 bits once, at the very
 * end, with the preview's dither. The work runs in bands of rows with a pause
 * after each, so the page stays responsive and only one band is held twice.
 */
export async function exportScan({
  scan,
  region,
  coefficients,
  format,
  limits = DEFAULT_EXPORT_LIMITS,
  onProgress,
  signal,
}: ScanExportRequest): Promise<ExportResult> {
  checkAborted(signal);
  const plan = planExportSize(region, format === 'tiff' ? NO_LIMITS : limits);
  const invert = createLinear16Inverter(coefficients);
  const read = readRegion(scan.image, region, plan);
  const rows = Math.max(
    1,
    Math.floor((PIXELS_PER_STEP * plan.height) / (region.width * region.height))
  );

  /** Inverts the scan band by band, handing each to `write`. */
  const run = async (
    write: (band: Uint16Array<ArrayBuffer>, top: number) => void
  ) => {
    for (let top = 0; top < plan.height; top += rows) {
      const band = read(rows);
      invert(band, band);
      write(band, top);
      onProgress?.(Math.min(1, (top + rows) / plan.height));
      // eslint-disable-next-line react-doctor/async-await-in-loop -- the pause between bands is the point: it lets the page paint and answer input
      await nextTask();
      checkAborted(signal);
    }
  };

  if (format === 'tiff') {
    const parts: BlobPart[] = [
      tiffHeader({
        width: plan.width,
        height: plan.height,
        dpi: scan.image.dpi,
        curve: 'srgb',
        description: `Positive from a ${scan.scannerName} scan, sRGB, 16-bit`,
        tags: scan.tags,
      }),
    ];
    // Each band becomes a blob at once: browsers keep those outside the
    // page's own memory.
    await run((band) => parts.push(new Blob([tiffPixels(band)])));
    return { blob: new Blob(parts, { type: 'image/tiff' }), plan };
  }

  const canvas = document.createElement('canvas');
  try {
    canvas.width = plan.width;
    canvas.height = plan.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('The browser could not create a canvas.');
    await run((band, top) =>
      ctx.putImageData(ditheredBytes(band, plan.width, top), 0, top)
    );
    const blob = await canvasToBlob(canvas, format);
    checkAborted(signal);
    return { blob, plan };
  } finally {
    releaseCanvas(canvas);
  }
}

/** A band of 16-bit samples as canvas pixels, dithered like the preview. */
function ditheredBytes(
  band: Uint16Array,
  width: number,
  top: number
): ImageData {
  const image = new ImageData(width, band.length / 3 / width);
  for (let p = 0; p * 3 < band.length; p++) {
    const row = top + Math.floor(p / width);
    const dither = orderedDither(p % width, row) * DITHER_AMOUNT * 255;
    // The image data clamps and rounds.
    image.data[p * 4] = band[p * 3] / 257 + dither;
    image.data[p * 4 + 1] = band[p * 3 + 1] / 257 + dither;
    image.data[p * 4 + 2] = band[p * 3 + 2] / 257 + dither;
    image.data[p * 4 + 3] = 255;
  }
  return image;
}
