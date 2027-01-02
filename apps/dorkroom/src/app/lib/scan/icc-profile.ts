/** The tone curve of a profile: straight through, or sRGB's. */
export type ProfileCurve = 'linear' | 'srgb';

/** sRGB's primaries and white, adapted to D50 as ICC profiles store them. */
const WHITE = [0.9642, 1, 0.8249] as const;
const PRIMARIES = {
  r: [0.43607, 0.22249, 0.01392],
  g: [0.38515, 0.71687, 0.09708],
  b: [0.14307, 0.06061, 0.7141],
} as const;

const DESCRIPTIONS = {
  linear: 'Dorkroom linear RGB (sRGB primaries, gamma 1.0)',
  srgb: 'Dorkroom sRGB',
} satisfies Record<ProfileCurve, string>;

const HEADER_BYTES = 128;

/** Entries in the sRGB curve; viewers interpolate between them. */
const CURVE_ENTRIES = 4096;

const srgbToLinear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

function writeText(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

const s15Fixed16 = (v: number) => Math.round(v * 65_536);

/** A tag's data: a type signature, four zero bytes, then `bytes` more. */
function tagData(
  type: string,
  bytes: number,
  fill: (view: DataView) => void
): Uint8Array {
  const data = new Uint8Array(8 + bytes);
  const view = new DataView(data.buffer);
  writeText(view, 0, type);
  fill(view);
  return data;
}

const xyzTag = (xyz: readonly number[]) =>
  tagData('XYZ ', 12, (view) => {
    xyz.forEach((v, i) => view.setInt32(8 + i * 4, s15Fixed16(v)));
  });

/** An ICC v2 text description: ASCII, with its Unicode and Mac parts empty. */
const descriptionTag = (text: string) =>
  tagData('desc', 4 + text.length + 1 + 78, (view) => {
    view.setUint32(8, text.length + 1);
    writeText(view, 12, text);
  });

const curveTag = (curve: ProfileCurve) =>
  curve === 'linear'
    ? // No entries means the identity.
      tagData('curv', 4, () => {})
    : tagData('curv', 4 + CURVE_ENTRIES * 2, (view) => {
        view.setUint32(8, CURVE_ENTRIES);
        for (let i = 0; i < CURVE_ENTRIES; i++) {
          const linear = srgbToLinear(i / (CURVE_ENTRIES - 1));
          view.setUint16(12 + i * 2, Math.round(linear * 65_535));
        }
      });

/**
 * A small ICC v2 display profile with sRGB's primaries and the given tone
 * curve. A linear TIFF without one opens far too dark, because readers assume
 * sRGB. It describes the file's encoding; it does not measure the scanner.
 */
export function iccProfile(curve: ProfileCurve): Uint8Array<ArrayBuffer> {
  const trc = curveTag(curve);
  const tags: readonly (readonly [string, Uint8Array])[] = [
    ['desc', descriptionTag(DESCRIPTIONS[curve])],
    [
      'cprt',
      tagData('text', 14, (view) => writeText(view, 8, 'Public domain')),
    ],
    ['wtpt', xyzTag(WHITE)],
    ['rXYZ', xyzTag(PRIMARIES.r)],
    ['gXYZ', xyzTag(PRIMARIES.g)],
    ['bXYZ', xyzTag(PRIMARIES.b)],
    ['rTRC', trc],
    ['gTRC', trc],
    ['bTRC', trc],
  ];

  let end = HEADER_BYTES + 4 + tags.length * 12;
  // The three channels share one curve, as the format allows.
  const offsets = new Map<Uint8Array, number>();
  for (const [, data] of tags) {
    if (offsets.has(data)) continue;
    offsets.set(data, end);
    end += Math.ceil(data.length / 4) * 4;
  }

  const profile = new Uint8Array(end);
  const view = new DataView(profile.buffer);
  view.setUint32(0, end);
  view.setUint32(8, 0x02_10_00_00);
  writeText(view, 12, 'mntrRGB XYZ ');
  [2026, 1, 1].forEach((part, i) => view.setUint16(24 + i * 2, part));
  writeText(view, 36, 'acsp');
  WHITE.forEach((v, i) => view.setInt32(68 + i * 4, s15Fixed16(v)));

  view.setUint32(HEADER_BYTES, tags.length);
  tags.forEach(([signature, data], i) => {
    const entry = HEADER_BYTES + 4 + i * 12;
    const offset = offsets.get(data) ?? 0;
    writeText(view, entry, signature);
    view.setUint32(entry + 4, offset);
    view.setUint32(entry + 8, data.length);
    profile.set(data, offset);
  });
  return profile;
}
