import {
  analyzeNegative,
  deriveCoefficients,
  invertPixel,
  type Rgb,
} from '@dorkroom/logic';
import { afterEach, describe, expect, it } from 'vitest';
import type { ScanDocument } from '../../../lib/scan/scan-document';
import { invertPixelsDithered } from '../cpu-inversion';
import { loadScan } from '../decode-image';
import { exportScan } from '../export-scan';
import { createInversionRenderer } from '../inversion-renderer';
import {
  canvasPixels,
  type FakeCanvasEnvironment,
  installFakeCanvas,
  ORANGE_BASE,
  syntheticNegative,
} from './fake-canvas';

const WIDTH = 320;
const HEIGHT = 40;

/** Clear film, then a ramp into very dense highlights. */
function denseScan(): ScanDocument {
  const rgb = new Uint16Array(WIDTH * HEIGHT * 3);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const density = x < 30 ? 0 : (2.4 * (x - 30)) / (WIDTH - 31);
      ORANGE_BASE.forEach((v, c) => {
        rgb[(y * WIDTH + x) * 3 + c] = Math.round(
          v * 0.85 * 10 ** -density * 65_535
        );
      });
    }
  }
  return {
    image: { width: WIDTH, height: HEIGHT, dpi: 3600, rgb },
    name: 'scan-1-3600dpi',
    scannerName: 'Test scanner',
  };
}

let env: FakeCanvasEnvironment | null = null;
afterEach(() => env?.restore());

async function prepare() {
  env = installFakeCanvas(() => syntheticNegative(1, 1));
  const scan = denseScan();
  const loaded = await loadScan(scan);
  const base: Rgb = [
    ORANGE_BASE[0] * 0.85,
    ORANGE_BASE[1] * 0.85,
    ORANGE_BASE[2] * 0.85,
  ];
  const coefficients = deriveCoefficients({
    statistics: analyzeNegative({
      image: loaded.samples,
      filmType: loaded.filmType,
      base,
    }),
  });
  return { scan, loaded, coefficients };
}

describe('loadScan', () => {
  it('keeps the 16-bit samples and sees the orange mask', async () => {
    const { scan, loaded } = await prepare();
    expect(loaded.filmType).toBe('c41');
    expect(loaded.samples.linear16).toEqual(scan.image.rgb);
    expect(loaded.original).toEqual({ width: WIDTH, height: HEIGHT });
  });
});

describe('exportScan', () => {
  it('writes the reference inversion of every 16-bit sample to a TIFF', async () => {
    const { scan, coefficients } = await prepare();
    const progress: number[] = [];
    const { blob, plan } = await exportScan({
      scan,
      region: { x: 100, y: 4, width: 220, height: 30 },
      coefficients,
      format: 'tiff',
      onProgress: (value) => progress.push(value),
    });
    expect(plan).toMatchObject({ width: 220, height: 30, downscaled: false });
    expect(blob.type).toBe('image/tiff');
    expect(progress.at(-1)).toBe(1);

    const buffer = await blob.arrayBuffer();
    // Nothing follows the pixels, so they are the end of the file.
    const pixels = new Uint16Array(buffer.slice(-220 * 30 * 6));
    const tones = new Set<number>();
    for (let x = 0; x < 220; x++) {
      const at = (4 * WIDTH + 100 + x) * 3;
      const expected = invertPixel(
        [
          scan.image.rgb[at] / 65_535,
          scan.image.rgb[at + 1] / 65_535,
          scan.image.rgb[at + 2] / 65_535,
        ],
        coefficients
      );
      expected.forEach((v, c) => {
        expect(Math.abs(pixels[x * 3 + c] - v * 65_535)).toBeLessThanOrEqual(1);
      });
      tones.add(pixels[x * 3 + 2]);
    }
    // More tones than 8 bits have room for in the whole scale's top half.
    expect(tones.size).toBeGreaterThan(180);
  });

  it('rounds to 8 bits once for a canvas format, within the dither', async () => {
    const { scan, coefficients } = await prepare();
    const seen: Uint8ClampedArray[] = [];
    env?.toBlob.mockImplementation(function (
      this: HTMLCanvasElement,
      callback: (blob: Blob | null) => void
    ) {
      const pixels = canvasPixels(this);
      if (pixels) seen.push(pixels.data.slice());
      callback(new Blob(['png']));
    });
    await exportScan({
      scan,
      region: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
      coefficients,
      format: 'png',
    });
    for (let x = 0; x < WIDTH; x++) {
      const expected = invertPixel(
        [
          scan.image.rgb[x * 3] / 65_535,
          scan.image.rgb[x * 3 + 1] / 65_535,
          scan.image.rgb[x * 3 + 2] / 65_535,
        ],
        coefficients
      );
      expected.forEach((v, c) => {
        expect(Math.abs(seen[0][x * 4 + c] - v * 255)).toBeLessThanOrEqual(1);
      });
    }
  });

  it('gives the tones that the preview shows, in dense highlights too', async () => {
    const { scan, loaded, coefficients } = await prepare();
    const seen: Uint8ClampedArray[] = [];
    env?.toBlob.mockImplementation(function (
      this: HTMLCanvasElement,
      callback: (blob: Blob | null) => void
    ) {
      const pixels = canvasPixels(this);
      if (pixels) seen.push(pixels.data.slice());
      callback(new Blob(['png']));
    });
    await exportScan({
      scan,
      region: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
      coefficients,
      format: 'png',
    });

    const renderer = createInversionRenderer({ linear16: true });
    renderer?.setSource(loaded.samples);
    expect(renderer?.render(coefficients)).toBe(true);
    const preview = renderer && canvasPixels(renderer.canvas);
    expect(preview?.data).toEqual(seen[0]);

    // The 8-bit proxy would not do: its blue highlights fall into steps.
    const from8Bits = new Uint8ClampedArray(seen[0].length);
    invertPixelsDithered(loaded.proxy, coefficients, from8Bits);
    const worst = seen[0].reduce(
      (most, v, i) => Math.max(most, Math.abs(v - from8Bits[i])),
      0
    );
    expect(worst).toBeGreaterThan(3);
  });

  it('shrinks a canvas export over the cap but never a TIFF', async () => {
    const { scan, coefficients } = await prepare();
    const request = {
      scan,
      region: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
      coefficients,
      limits: { maxPixels: 3200, maxSide: 4096 },
    };
    const png = await exportScan({ ...request, format: 'png' });
    expect(png.plan).toMatchObject({ width: 160, height: 20 });
    const tiff = await exportScan({ ...request, format: 'tiff' });
    expect(tiff.plan).toMatchObject({ width: WIDTH, height: HEIGHT });
  });

  it('stops when aborted', async () => {
    const { scan, coefficients } = await prepare();
    const controller = new AbortController();
    await expect(
      exportScan({
        scan,
        region: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
        coefficients,
        format: 'tiff',
        signal: controller.signal,
        onProgress: () => controller.abort(),
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
