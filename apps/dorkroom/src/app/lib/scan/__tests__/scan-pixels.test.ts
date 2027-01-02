import { linearToSrgb } from '@dorkroom/logic';
import { describe, expect, it } from 'vitest';
import type { ScanImage } from '../../scanner/types';
import {
  buildScanProxy,
  findScanFrame,
  readRegion,
  rotateScan,
} from '../scan-pixels';

function makeScan(
  width: number,
  height: number,
  paint: (x: number, y: number) => readonly [number, number, number]
): ScanImage {
  const rgb = new Uint16Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rgb.set(paint(x, y), (y * width + x) * 3);
  }
  return { width, height, dpi: 600, rgb };
}

describe('readRegion', () => {
  const scan = makeScan(6, 4, (x, y) => [x, y, x * 10 + y]);

  it('passes samples through at full size, band by band', () => {
    const read = readRegion(
      scan,
      { x: 1, y: 1, width: 3, height: 3 },
      { width: 3, height: 3 }
    );
    expect([...read(2)]).toEqual([
      1, 1, 11, 2, 1, 21, 3, 1, 31, 1, 2, 12, 2, 2, 22, 3, 2, 32,
    ]);
    // The last band holds only the rows that are left.
    expect(read(2)).toHaveLength(9);
  });

  it('averages the exact area each pixel covers', () => {
    const wedge = makeScan(3, 1, (x) => [[0, 300, 900][x], 0, 0]);
    const read = readRegion(
      wedge,
      { x: 0, y: 0, width: 3, height: 1 },
      { width: 2, height: 1 }
    );
    // 1.5 source pixels each: (0 + 300/2) / 1.5 and (300/2 + 900) / 1.5.
    const out = read(1);
    expect([out[0], out[3]]).toEqual([100, 700]);
  });
});

describe('buildScanProxy', () => {
  it('averages in linear light, then encodes', async () => {
    // A fine black and white grid is half the light, not half the code value.
    const scan = makeScan(200, 100, (x, y) =>
      (x + y) % 2 ? [65_535, 65_535, 65_535] : [0, 0, 0]
    );
    const { linear16, pixels } = await buildScanProxy(scan, 100);
    expect([pixels.width, pixels.height]).toEqual([100, 50]);
    expect(linear16[0]).toBeCloseTo(32_768, -1);
    expect(pixels.data[0]).toBe(Math.round(linearToSrgb(0.5) * 255));
    expect(pixels.data[3]).toBe(255);
  });
});

describe('rotateScan', () => {
  it('turns a quarter clockwise and is the identity after four', async () => {
    const scan = makeScan(3, 2, (x, y) => [x, y, 7]);
    const turned = await rotateScan(scan);
    expect([turned.width, turned.height]).toEqual([2, 3]);
    // The top right corner was the top left.
    expect([...turned.rgb.subarray(3, 6)]).toEqual([0, 0, 7]);
    expect([...turned.rgb.subarray(0, 3)]).toEqual([0, 1, 7]);
    let back = turned;
    for (let n = 0; n < 3; n++) back = await rotateScan(back);
    expect(back).toEqual(scan);
  });
});

describe('findScanFrame', () => {
  const film = [30_000, 14_000, 7000] as const;
  const holder = [25, 20, 20] as const;

  it('trims the black holder and its soft edge', async () => {
    const scan = makeScan(200, 100, (x, y) =>
      x < 10 || x >= 185 || y < 5 ? holder : film
    );
    expect(findScanFrame(await buildScanProxy(scan, 200))).toEqual({
      x: 12,
      y: 6,
      width: 200 - 12 - 17,
      height: 94,
    });
  });

  it('keeps the whole frame when there is no holder in it', async () => {
    const scan = makeScan(200, 100, () => film);
    expect(findScanFrame(await buildScanProxy(scan, 200))).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 100,
    });
  });

  it('does not crop into a picture that is dense to its edge', async () => {
    const scan = makeScan(200, 100, (x) => (x < 90 ? holder : film));
    expect(findScanFrame(await buildScanProxy(scan, 200)).x).toBe(0);
  });
});
