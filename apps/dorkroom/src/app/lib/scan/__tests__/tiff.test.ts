import { describe, expect, it } from 'vitest';
import { iccProfile } from '../icc-profile';
import { tiffHeader, tiffPixels } from '../tiff';

const SIZES: ReadonlyMap<number, number> = new Map([
  [2, 1],
  [3, 2],
  [4, 4],
  [5, 8],
  [7, 1],
]);

/** A small TIFF reader written from the specification, not from the encoder. */
function readTiff(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  expect(view.getUint16(0)).toBe(0x49_49);
  expect(view.getUint16(2, true)).toBe(42);
  const directory = view.getUint32(4, true);
  const count = view.getUint16(directory, true);
  const tags = new Map<number, number[]>();
  const order: number[] = [];
  for (let n = 0; n < count; n++) {
    const entry = directory + 2 + n * 12;
    const tag = view.getUint16(entry, true);
    const type = view.getUint16(entry + 2, true);
    const length = view.getUint32(entry + 4, true);
    const size = SIZES.get(type) ?? 0;
    const at = size * length <= 4 ? entry + 8 : view.getUint32(entry + 8, true);
    expect(at % 2).toBe(0);
    order.push(tag);
    tags.set(
      tag,
      Array.from({ length }, (_, i) => {
        const o = at + i * size;
        if (type === 3) return view.getUint16(o, true);
        if (type === 4) return view.getUint32(o, true);
        if (type === 5)
          return view.getUint32(o, true) / view.getUint32(o + 4, true);
        return view.getUint8(o);
      })
    );
  }
  expect(view.getUint32(directory + 2 + count * 12, true)).toBe(0);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  const pixels: number[] = [];
  const counts = tags.get(279) ?? [];
  (tags.get(273) ?? []).forEach((offset, strip) => {
    for (let i = 0; i < counts[strip]; i += 2) {
      pixels.push(view.getUint16(offset + i, true));
    }
  });
  return { tags, pixels };
}

const WIDTH = 7;
const HEIGHT = 70;

async function encode() {
  const samples = Uint16Array.from(
    { length: WIDTH * HEIGHT * 3 },
    (_, i) => (i * 44_497) % 65_536
  );
  const blob = new Blob([
    tiffHeader({
      width: WIDTH,
      height: HEIGHT,
      dpi: 3600,
      curve: 'linear',
      description: 'Linear scan',
    }),
    tiffPixels(samples),
  ]);
  return { samples, buffer: await blob.arrayBuffer() };
}

describe('tiffHeader', () => {
  it('decodes back to every sample, across strips', async () => {
    const { samples, buffer } = await encode();
    const { tags, pixels } = readTiff(buffer);
    expect(pixels).toEqual([...samples]);
    // 70 rows in strips of 32: two full and one short, ending the file.
    const offsets = tags.get(273) ?? [];
    const counts = tags.get(279) ?? [];
    expect(counts).toHaveLength(3);
    expect(offsets[2] + counts[2]).toBe(buffer.byteLength);
  });

  it('declares 16-bit interleaved RGB at the scan resolution', async () => {
    const { tags } = readTiff((await encode()).buffer);
    expect(tags.get(256)).toEqual([WIDTH]);
    expect(tags.get(257)).toEqual([HEIGHT]);
    expect(tags.get(258)).toEqual([16, 16, 16]);
    expect(tags.get(259)).toEqual([1]);
    expect(tags.get(262)).toEqual([2]);
    expect(tags.get(277)).toEqual([3]);
    expect(tags.get(282)).toEqual([3600]);
    expect(tags.get(283)).toEqual([3600]);
    expect(tags.get(284)).toEqual([1]);
    expect(tags.get(296)).toEqual([2]);
    expect(String.fromCharCode(...(tags.get(270) ?? []))).toBe('Linear scan\0');
    expect(tags.get(34_675)).toEqual([...iccProfile('linear')]);
  });

  it('fits values of four bytes or less inside the directory', () => {
    const header = tiffHeader({
      width: 4,
      height: 2,
      dpi: 600,
      curve: 'srgb',
      description: 'ab',
    });
    const file = new Uint8Array(header.length + 48);
    file.set(header);
    const { tags, pixels } = readTiff(file.buffer);
    expect(tags.get(270)).toEqual([97, 98, 0]);
    expect(pixels).toHaveLength(24);
  });
});

describe('iccProfile', () => {
  const read = (curve: 'linear' | 'srgb') => {
    const profile = iccProfile(curve);
    const view = new DataView(profile.buffer);
    const text = (at: number, length: number) =>
      String.fromCharCode(...profile.subarray(at, at + length));
    const tags = new Map(
      Array.from({ length: view.getUint32(128) }, (_, i) => {
        const entry = 132 + i * 12;
        return [text(entry, 4), view.getUint32(entry + 4)] as const;
      })
    );
    return { profile, view, text, tags };
  };

  it('is an RGB display profile of its stated size', () => {
    const { profile, view, text, tags } = read('linear');
    expect(view.getUint32(0)).toBe(profile.length);
    expect(text(12, 12)).toBe('mntrRGB XYZ ');
    expect(text(36, 4)).toBe('acsp');
    expect([...tags.keys()].sort()).toEqual([
      'bTRC',
      'bXYZ',
      'cprt',
      'desc',
      'gTRC',
      'gXYZ',
      'rTRC',
      'rXYZ',
      'wtpt',
    ]);
  });

  it('is the identity for linear light and the sRGB curve otherwise', () => {
    const linear = read('linear');
    expect(linear.view.getUint32((linear.tags.get('rTRC') ?? 0) + 8)).toBe(0);
    const srgb = read('srgb');
    const curve = srgb.tags.get('rTRC') ?? 0;
    const entries = srgb.view.getUint32(curve + 8);
    const at = (i: number) => srgb.view.getUint16(curve + 12 + i * 2) / 65_535;
    expect(at(0)).toBe(0);
    expect(at(entries - 1)).toBe(1);
    expect(at(Math.round((entries - 1) / 2))).toBeCloseTo(0.2141, 3);
  });
});
