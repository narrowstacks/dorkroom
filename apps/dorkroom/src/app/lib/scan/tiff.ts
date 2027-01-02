import { iccProfile, type ProfileCurve } from './icc-profile';

export interface TiffInfo {
  width: number;
  height: number;
  dpi: number;
  /** How the samples are encoded; the matching ICC profile is embedded. */
  curve: ProfileCurve;
  /** ASCII, shown by viewers as the image description. */
  description: string;
}

const SHORT = 3;
const LONG = 4;
const ASCII = 2;
const RATIONAL = 5;
const UNDEFINED = 7;

const TYPE_BYTES = {
  [ASCII]: 1,
  [SHORT]: 2,
  [LONG]: 4,
  [RATIONAL]: 8,
  [UNDEFINED]: 1,
} as const;

interface Field {
  tag: number;
  type: keyof typeof TYPE_BYTES;
  /** One number per value; a rational is its numerator over 1000. */
  values: ArrayLike<number>;
}

const RATIONAL_UNIT = 1000;

/** Rows per strip: about a megabyte each at 3600 dpi, so readers can stream. */
const STRIP_ROWS = 32;

const asciiValues = (text: string) => [
  ...Array.from(text, (char) => {
    const code = char.charCodeAt(0);
    return code < 128 ? code : 63;
  }),
  0,
];

/** Bytes of one row of 16-bit RGB. */
export const tiffRowBytes = (width: number) => width * 6;

/**
 * Everything in an uncompressed 16-bit RGB TIFF before its pixels: header,
 * tags and ICC profile. The pixels follow as one run of little endian
 * samples, top row first, so a file is `new Blob([header, ...rows])` and no
 * step holds a second copy of the picture.
 */
export function tiffHeader({
  width,
  height,
  dpi,
  curve,
  description,
}: TiffInfo): Uint8Array<ArrayBuffer> {
  const strips = Math.ceil(height / STRIP_ROWS);
  const stripBytes = STRIP_ROWS * tiffRowBytes(width);
  const resolution = [Math.round(dpi * RATIONAL_UNIT)];
  const stripOffsets = new Array<number>(strips).fill(0);

  // Tags must be in ascending order.
  const fields: Field[] = [
    { tag: 254, type: LONG, values: [0] }, // A single full-size image
    { tag: 256, type: LONG, values: [width] },
    { tag: 257, type: LONG, values: [height] },
    { tag: 258, type: SHORT, values: [16, 16, 16] }, // Bits per sample
    { tag: 259, type: SHORT, values: [1] }, // No compression
    { tag: 262, type: SHORT, values: [2] }, // RGB
    { tag: 270, type: ASCII, values: asciiValues(description) },
    { tag: 273, type: LONG, values: stripOffsets },
    { tag: 274, type: SHORT, values: [1] }, // Top row first
    { tag: 277, type: SHORT, values: [3] }, // Samples per pixel
    { tag: 278, type: LONG, values: [STRIP_ROWS] },
    {
      tag: 279,
      type: LONG,
      values: stripOffsets.map((_, i) =>
        i < strips - 1
          ? stripBytes
          : (height - i * STRIP_ROWS) * tiffRowBytes(width)
      ),
    },
    { tag: 282, type: RATIONAL, values: resolution },
    { tag: 283, type: RATIONAL, values: resolution },
    { tag: 284, type: SHORT, values: [1] }, // Interleaved
    { tag: 296, type: SHORT, values: [2] }, // Inches
    { tag: 305, type: ASCII, values: asciiValues('Dorkroom (dorkroom.art)') },
    { tag: 339, type: SHORT, values: [1, 1, 1] }, // Unsigned integers
    { tag: 34_675, type: UNDEFINED, values: iccProfile(curve) },
  ];

  const byteLength = (field: Field) =>
    field.values.length * TYPE_BYTES[field.type];
  const directory = 8;
  let end = directory + 2 + fields.length * 12 + 4;
  // Values over four bytes live after the directory, each on an even offset.
  const offsets = fields.map((field) => {
    if (byteLength(field) <= 4) return null;
    const offset = end;
    end += Math.ceil(byteLength(field) / 2) * 2;
    return offset;
  });
  for (let i = 0; i < strips; i++) stripOffsets[i] = end + i * stripBytes;

  const header = new Uint8Array(end);
  const view = new DataView(header.buffer);
  view.setUint16(0, 0x49_49); // "II", little endian
  view.setUint16(2, 42, true);
  view.setUint32(4, directory, true);
  view.setUint16(directory, fields.length, true);
  fields.forEach((field, i) => {
    const entry = directory + 2 + i * 12;
    view.setUint16(entry, field.tag, true);
    view.setUint16(entry + 2, field.type, true);
    view.setUint32(entry + 4, field.values.length, true);
    const offset = offsets[i];
    if (offset !== null) view.setUint32(entry + 8, offset, true);
    writeValues(view, offset ?? entry + 8, field);
  });
  return header;
}

function writeValues(view: DataView, start: number, { type, values }: Field) {
  const size = TYPE_BYTES[type];
  for (let i = 0; i < values.length; i++) {
    const at = start + i * size;
    if (type === SHORT) view.setUint16(at, values[i], true);
    else if (type === LONG) view.setUint32(at, values[i], true);
    else if (type === RATIONAL) {
      view.setUint32(at, values[i], true);
      view.setUint32(at + 4, RATIONAL_UNIT, true);
    } else view.setUint8(at, values[i]);
  }
}

/** True where a `Uint16Array`'s bytes are already in the file's order. */
const LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

/** Samples as the little endian bytes a TIFF from {@link tiffHeader} holds. */
export function tiffPixels(
  samples: Uint16Array<ArrayBuffer>
): Uint16Array<ArrayBuffer> {
  return LITTLE_ENDIAN
    ? samples
    : samples.map((v) => ((v & 0xff) << 8) | (v >> 8));
}
