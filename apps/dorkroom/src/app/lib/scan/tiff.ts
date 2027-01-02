import { iccProfile, type ProfileCurve } from './icc-profile';
import { type PhotoLocation, type PhotoTags, plainText } from './photo-tags';

export interface TiffInfo {
  width: number;
  height: number;
  dpi: number;
  /** How the samples are encoded; the matching ICC profile is embedded. */
  curve: ProfileCurve;
  /** ASCII, shown by viewers as the image description. */
  description: string;
  /** Written as TIFF, EXIF and GPS tags. */
  tags?: PhotoTags;
}

const BYTE = 1;
const SHORT = 3;
const LONG = 4;
const ASCII = 2;
const RATIONAL = 5;
const UNDEFINED = 7;

/** Bytes of one stored number. */
const NUMBER_BYTES = {
  [BYTE]: 1,
  [ASCII]: 1,
  [SHORT]: 2,
  [LONG]: 4,
  [RATIONAL]: 4,
  [UNDEFINED]: 1,
} as const;

interface Field {
  tag: number;
  type: keyof typeof NUMBER_BYTES;
  /** The stored numbers; a rational is two, numerator then denominator. */
  values: ArrayLike<number>;
}

/** Rows per strip: about a megabyte each at 3600 dpi, so readers can stream. */
const STRIP_ROWS = 32;

/** Letters and marks that do not come apart into ASCII and an accent. */
const ASCII_STAND_INS = new Map([
  ['ß', 'ss'],
  ['æ', 'ae'],
  ['Æ', 'AE'],
  ['œ', 'oe'],
  ['Œ', 'OE'],
  ['ø', 'o'],
  ['Ø', 'O'],
  ['ł', 'l'],
  ['Ł', 'L'],
  ['đ', 'd'],
  ['Đ', 'D'],
  ['×', 'x'],
  ['‘', "'"],
  ['’', "'"],
  ['“', '"'],
  ['”', '"'],
  ['–', '-'],
  ['—', '-'],
]);

/** Text as the 7-bit ASCII that these tags allow, ending in a zero. */
const asciiValues = (text: string) => [
  ...Array.from(
    plainText(text)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, ''),
    (char) => ASCII_STAND_INS.get(char) ?? char
  )
    .join('')
    .split('')
    .map((char) => {
      const code = char.charCodeAt(0);
      return code < 128 ? code : 63;
    }),
  0,
];

const ascii = (tag: number, text: string | undefined): Field[] =>
  text ? [{ tag, type: ASCII, values: asciiValues(text) }] : [];

const rational = (tag: number, ...values: number[]): Field => ({
  tag,
  type: RATIONAL,
  values,
});

/** `2026-11-13T15:04:05` as EXIF writes it. */
const exifTime = (local: string) =>
  local.replace(/-/g, ':').replace('T', ' ').slice(0, 19);

/** `1/125` for 0.008, and a decimal fraction for speeds that are not one. */
function exposureFraction(seconds: number): [number, number] {
  const parts = Math.round(1 / seconds);
  if (parts >= 1 && Math.abs(seconds * parts - 1) < 0.002) return [1, parts];
  return seconds < 1
    ? [Math.round(seconds * 1_000_000), 1_000_000]
    : [Math.round(seconds * 1000), 1000];
}

/** An angle as degrees, minutes and seconds to a ten-thousandth. */
function degreeParts(angle: number): number[] {
  const unit = 10_000;
  const total = Math.round(Math.abs(angle) * 3600 * unit);
  return [
    Math.floor(total / (3600 * unit)),
    1,
    Math.floor(total / (60 * unit)) % 60,
    1,
    total % (60 * unit),
    unit,
  ];
}

const isAscii = (text: string) => /^[\x20-\x7e]*$/.test(text);

/** EXIF's comment field, which takes any script where the description cannot:
 *  an eight-byte name of the encoding, then the text. */
const unicodeComment = (text: string) => [
  ...Array.from('UNICODE\0', (char) => char.charCodeAt(0)),
  ...Array.from({ length: text.length * 2 }, (_, i) => {
    const code = text.charCodeAt(i >> 1);
    return i % 2 === 0 ? code & 0xff : code >> 8;
  }),
];

/** Tag numbers and types are those of EXIF 2.31, section 4.6. */
function exifFields(tags: PhotoTags, curve: ProfileCurve): Field[] {
  const { iso, aperture, shutterSeconds, focalLength, takenAt, caption } = tags;
  const fields: Field[] = [];
  if (shutterSeconds) {
    fields.push(rational(33_434, ...exposureFraction(shutterSeconds)));
  }
  if (aperture) fields.push(rational(33_437, Math.round(aperture * 100), 100));
  if (iso) {
    fields.push(
      { tag: 34_855, type: SHORT, values: [Math.min(iso, 65_535)] },
      { tag: 34_864, type: SHORT, values: [0] } // Which ISO measure: unknown
    );
  }
  fields.push(
    { tag: 36_864, type: UNDEFINED, values: [48, 50, 51, 49] }, // "0231"
    ...ascii(36_867, takenAt && exifTime(takenAt.local)), // When taken
    ...ascii(36_868, exifTime(tags.scannedAt.local)), // When digitized
    ...ascii(36_880, tags.scannedAt.offset), // Zone of tag 306
    ...ascii(36_881, takenAt?.offset),
    ...ascii(36_882, tags.scannedAt.offset)
  );
  if (focalLength) {
    fields.push(rational(37_386, Math.round(focalLength * 10), 10));
  }
  if (caption && !isAscii(caption)) {
    fields.push({
      tag: 37_510,
      type: UNDEFINED,
      values: unicodeComment(caption),
    });
  }
  fields.push(
    { tag: 40_960, type: UNDEFINED, values: [48, 49, 48, 48] }, // "0100"
    // sRGB, or uncalibrated: the profile says what it is
    { tag: 40_961, type: SHORT, values: [curve === 'srgb' ? 1 : 65_535] },
    ...ascii(42_036, tags.lens)
  );
  return fields;
}

function gpsFields({
  latitude,
  longitude,
  altitudeMeters,
}: PhotoLocation): Field[] {
  const fields: Field[] = [
    { tag: 0, type: BYTE, values: [2, 3, 0, 0] }, // Version
    ...ascii(1, latitude < 0 ? 'S' : 'N'),
    rational(2, ...degreeParts(latitude)),
    ...ascii(3, longitude < 0 ? 'W' : 'E'),
    rational(4, ...degreeParts(longitude)),
  ];
  if (altitudeMeters !== undefined) {
    fields.push(
      { tag: 5, type: BYTE, values: [altitudeMeters < 0 ? 1 : 0] },
      rational(6, Math.round(Math.abs(altitudeMeters) * 10), 10)
    );
  }
  fields.push(...ascii(18, 'WGS-84'));
  return fields;
}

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
  tags,
}: TiffInfo): Uint8Array<ArrayBuffer> {
  const strips = Math.ceil(height / STRIP_ROWS);
  const stripBytes = STRIP_ROWS * tiffRowBytes(width);
  const resolution = [Math.round(dpi * 1000), 1000];
  const stripOffsets = new Array<number>(strips).fill(0);
  const exif = tags ? exifFields(tags, curve) : null;
  const gps = tags?.location ? gpsFields(tags.location) : null;
  // Where the two lists above start, filled in once that is known.
  const exifOffset = [0];
  const gpsOffset = [0];

  // Tags must be in ascending order.
  const fields: Field[] = [
    { tag: 254, type: LONG, values: [0] }, // A single full-size image
    { tag: 256, type: LONG, values: [width] },
    { tag: 257, type: LONG, values: [height] },
    { tag: 258, type: SHORT, values: [16, 16, 16] }, // Bits per sample
    { tag: 259, type: SHORT, values: [1] }, // No compression
    { tag: 262, type: SHORT, values: [2] }, // RGB
    {
      tag: 270,
      type: ASCII,
      values: asciiValues(
        tags?.caption ? `${tags.caption}. ${description}` : description
      ),
    },
    ...ascii(271, tags?.cameraMaker),
    ...ascii(272, tags?.cameraModel),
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
    ...ascii(306, tags && exifTime(tags.scannedAt.local)),
    { tag: 339, type: SHORT, values: [1, 1, 1] }, // Unsigned integers
  ];

  if (exif) fields.push({ tag: 34_665, type: LONG, values: exifOffset });
  // The profile's tag, 34675, sorts between the two.
  fields.push({ tag: 34_675, type: UNDEFINED, values: iccProfile(curve) });
  if (gps) fields.push({ tag: 34_853, type: LONG, values: gpsOffset });

  const main = placeDirectory(fields, 8);
  const directories = [main];
  let end = main.end;
  const append = (extra: Field[], pointer: number[]) => {
    pointer[0] = end;
    const placed = placeDirectory(extra, end);
    directories.push(placed);
    end = placed.end;
  };
  if (exif) append(exif, exifOffset);
  if (gps) append(gps, gpsOffset);
  for (let i = 0; i < strips; i++) stripOffsets[i] = end + i * stripBytes;

  const header = new Uint8Array(end);
  const view = new DataView(header.buffer);
  view.setUint16(0, 0x49_49); // "II", little endian
  view.setUint16(2, 42, true);
  view.setUint32(4, main.start, true);
  for (const directory of directories) writeDirectory(view, directory);
  return header;
}

const byteLength = ({ type, values }: Field) =>
  values.length * NUMBER_BYTES[type];

interface Directory {
  fields: readonly Field[];
  start: number;
  /** Where each field's value goes, or null when it fits in its entry. */
  offsets: readonly (number | null)[];
  end: number;
}

/** Lays a list of tags out from `start`, which must be even. Values over four
 *  bytes live after the list, each on an even offset. */
function placeDirectory(fields: readonly Field[], start: number): Directory {
  let end = start + 2 + fields.length * 12 + 4;
  const offsets = fields.map((field) => {
    if (byteLength(field) <= 4) return null;
    const offset = end;
    end += Math.ceil(byteLength(field) / 2) * 2;
    return offset;
  });
  return { fields, start, offsets, end };
}

function writeDirectory(view: DataView, { fields, start, offsets }: Directory) {
  view.setUint16(start, fields.length, true);
  fields.forEach((field, i) => {
    const entry = start + 2 + i * 12;
    const count = field.values.length / (field.type === RATIONAL ? 2 : 1);
    view.setUint16(entry, field.tag, true);
    view.setUint16(entry + 2, field.type, true);
    view.setUint32(entry + 4, count, true);
    const offset = offsets[i];
    if (offset !== null) view.setUint32(entry + 8, offset, true);
    writeValues(view, offset ?? entry + 8, field);
  });
}

function writeValues(view: DataView, start: number, { type, values }: Field) {
  const size = NUMBER_BYTES[type];
  for (let i = 0; i < values.length; i++) {
    const at = start + i * size;
    if (size === 2) view.setUint16(at, values[i], true);
    else if (size === 4) view.setUint32(at, values[i], true);
    else view.setUint8(at, values[i]);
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
