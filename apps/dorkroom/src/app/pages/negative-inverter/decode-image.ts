import {
  detectFilmBase,
  fitLongEdge,
  type NegativeFilmType,
  type PixelRect,
  type PixelSize,
  PREVIEW_LONG_EDGE,
  type Rgb,
  type RgbaImage,
} from '@dorkroom/logic';
import type { ScanDocument } from '../../lib/scan/scan-document';
import {
  buildScanProxy,
  findScanFrame,
  type Linear16Pixels,
} from '../../lib/scan/scan-pixels';

/** Why a photo could not be opened. */
export type DecodeFailure = 'heic' | 'unreadable' | 'unsupported-browser';

export class ImageDecodeFailure extends Error {
  readonly reason: DecodeFailure;

  constructor(reason: DecodeFailure, options?: ErrorOptions) {
    super(decodeFailureMessage(reason), options);
    this.name = 'ImageDecodeFailure';
    this.reason = reason;
  }
}

export function decodeFailureMessage(reason: DecodeFailure): string {
  switch (reason) {
    case 'heic':
      return 'This browser cannot open HEIC photos. Open the page in Safari, or set your camera to save JPEG ("Most Compatible") and try again.';
    case 'unsupported-browser':
      return 'This browser cannot decode photos for this tool. Try a current version of Safari, Chrome, Firefox, or Edge.';
    case 'unreadable':
      return 'This file could not be opened as a photo. Try a JPEG or PNG.';
  }
}

/** HEIC/HEIF by MIME type or file name; browsers often leave the type empty. */
export function isHeicFile(file: Pick<File, 'name' | 'type'>): boolean {
  return (
    /^image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)
  );
}

/**
 * Decode a photo with its EXIF orientation applied, so a portrait phone shot
 * is processed upright. Optional resize options let the browser decode
 * straight to a smaller size where it supports them.
 */
export async function decodeImageFile(
  file: File,
  resize?: { width: number; height: number }
): Promise<ImageBitmap> {
  if (!('createImageBitmap' in window)) {
    throw new ImageDecodeFailure('unsupported-browser');
  }
  const options: ImageBitmapOptions = { imageOrientation: 'from-image' };
  if (resize) {
    options.resizeWidth = resize.width;
    options.resizeHeight = resize.height;
    options.resizeQuality = 'high';
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, options);
  } catch {
    // Browsers from before `imageOrientation: 'from-image'` was specified
    // reject the option value itself, so retry once with their defaults.
    try {
      bitmap = await createImageBitmap(file);
    } catch (cause) {
      throw new ImageDecodeFailure(isHeicFile(file) ? 'heic' : 'unreadable', {
        cause,
      });
    }
  }
  if (bitmap.width === 0 || bitmap.height === 0) {
    bitmap.close();
    throw new ImageDecodeFailure(isHeicFile(file) ? 'heic' : 'unreadable');
  }
  return bitmap;
}

interface NegativeProxy {
  /** Shown as the card's title, and the stem of the downloaded file. */
  name: string;
  /** Size of the decoded original, orientation applied. */
  original: PixelSize;
  /** Downscaled RGBA proxy for the preview. */
  proxy: ImageData;
  /** What picks and statistics read: the proxy, at the source's precision. */
  samples: RgbaImage;
}

/** A photo of a negative, ready for the interactive steps. */
export interface LoadedPhoto extends NegativeProxy {
  kind: 'photo';
  file: File;
}

/** A film scan, ready for the interactive steps. */
export interface LoadedScan extends NegativeProxy {
  kind: 'scan';
  scan: ScanDocument;
  samples: RgbaImage & Linear16Pixels;
  /** The picture inside the film holder's edges, in proxy pixels. */
  frame: PixelRect;
  /** Colour when the film has an orange mask. */
  filmType: NegativeFilmType;
}

export type LoadedNegative = LoadedPhoto | LoadedScan;

/** Release a canvas's backing store now rather than at garbage collection.
 *  iOS Safari counts live canvas memory against a small budget. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * A copy of `pixels` scaled so its long edge is at most `longEdge`, or
 * `pixels` itself when it already fits.
 */
export function downscaleImageData(
  pixels: ImageData,
  longEdge: number
): ImageData {
  const size = fitLongEdge(pixels, longEdge);
  if (size.width >= pixels.width && size.height >= pixels.height) {
    return pixels;
  }
  const source = document.createElement('canvas');
  const target = document.createElement('canvas');
  try {
    source.width = pixels.width;
    source.height = pixels.height;
    target.width = size.width;
    target.height = size.height;
    const from = source.getContext('2d');
    const to = target.getContext('2d', { willReadFrequently: true });
    if (!from || !to) return pixels;
    from.putImageData(pixels, 0, 0);
    to.imageSmoothingEnabled = true;
    to.imageSmoothingQuality = 'high';
    to.drawImage(source, 0, 0, size.width, size.height);
    return to.getImageData(0, 0, size.width, size.height);
  } finally {
    releaseCanvas(source);
    releaseCanvas(target);
  }
}

/**
 * Decode a photo and build its proxy (long edge {@link PREVIEW_LONG_EDGE}).
 * The full-size bitmap is closed before this returns: the original is decoded
 * again only at export.
 */
export async function loadNegative(file: File): Promise<LoadedPhoto> {
  const bitmap = await decodeImageFile(file);
  const original = { width: bitmap.width, height: bitmap.height };
  const size = fitLongEdge(original, PREVIEW_LONG_EDGE);
  const canvas = document.createElement('canvas');
  try {
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new ImageDecodeFailure('unsupported-browser');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    const proxy = ctx.getImageData(0, 0, size.width, size.height);
    return {
      kind: 'photo',
      name: file.name,
      file,
      original,
      proxy,
      samples: proxy,
    };
  } finally {
    bitmap.close();
    releaseCanvas(canvas);
  }
}

/**
 * How orange the clearest film must be, linear red to green and red to blue,
 * to be a colour negative's mask. Black and white bases are near neutral.
 */
const ORANGE_MASK = { redGreen: 1.3, redBlue: 1.8 } as const;

const hasOrangeMask = ([r, g, b]: Rgb) =>
  r >= ORANGE_MASK.redGreen * g && r >= ORANGE_MASK.redBlue * b;

/**
 * Prepare a film scan: a proxy averaged in linear light that keeps its 16-bit
 * samples, the frame inside the holder, and a guess at the film type.
 */
export async function loadScan(scan: ScanDocument): Promise<LoadedScan> {
  const built = await buildScanProxy(scan.image, PREVIEW_LONG_EDGE);
  const proxy = built.pixels;
  const samples = {
    data: proxy.data,
    width: proxy.width,
    height: proxy.height,
    linear16: built.linear16,
  };
  const frame = findScanFrame(built);
  const clearest = detectFilmBase(samples, 'c41', frame);
  return {
    kind: 'scan',
    name: scan.name,
    scan,
    original: { width: scan.image.width, height: scan.image.height },
    proxy,
    samples,
    frame,
    filmType: clearest && hasOrangeMask(clearest.rgb) ? 'c41' : 'bw',
  };
}
