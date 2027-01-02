import { z } from 'zod';
import {
  parseIso,
  type PhotoLocation,
  type PhotoTime,
  photoTimeOf,
} from './photo-tags';

/**
 * Reads the film logs that the Dorkroom iOS app exports: the whole log as
 * JSON, or one roll as CSV. The file is read in the page and goes nowhere.
 */

/** One frame of a film log, as far as a scan can use it. */
export interface LogFrame {
  number: number;
  takenAt?: PhotoTime;
  aperture?: number;
  shutterSeconds?: number;
  lens?: string;
  focalLength?: number;
  notes?: string;
  place?: string;
  location?: PhotoLocation;
}

/** One roll of a film log. */
export interface LogRoll {
  id: string;
  /** What to call it in a list. */
  label: string;
  film?: string;
  camera?: string;
  cameraMaker?: string;
  iso?: number;
  /** `2026-11-13`. */
  date?: string;
  notes?: string;
  /** In order of frame number, one of each. */
  frames: LogFrame[];
}

/** A field that reads as absent when it is malformed, so that one bad value
 *  costs only itself. */
const lenient = <T extends z.ZodType>(schema: T) =>
  schema.optional().catch(undefined);

const text = z
  .string()
  .trim()
  .transform((value) => value || undefined);
const positive = z.number().positive();
const frameNumber = z.number().int().min(0).max(999);

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  altitudeMeters: lenient(z.number()),
});

const shotSchema = z.object({
  frameNumber,
  aperture: lenient(positive),
  shutterSpeed: lenient(positive),
  lensId: lenient(z.string()),
  lensName: lenient(text),
  notes: lenient(text),
  place: lenient(text),
  location: lenient(locationSchema),
  takenAt: lenient(z.string()),
});

const rollSchema = z.object({
  id: z.string(),
  name: lenient(text),
  cameraId: lenient(z.string()),
  cameraName: lenient(text),
  filmStockName: lenient(text),
  iso: lenient(positive),
  notes: lenient(text),
  startedAt: lenient(z.string()),
  shots: z.array(shotSchema.nullable().catch(null)),
});

const exportSchema = z.object({
  app: z.literal('dorkroom'),
  kind: z.literal('film-log'),
  cameras: z
    .array(
      z.object({
        id: z.string(),
        brand: lenient(text),
        fixedLens: lenient(z.object({ focalLength: lenient(positive) })),
      })
    )
    .catch([]),
  lenses: z
    .array(z.object({ id: z.string(), focalLength: lenient(positive) }))
    .catch([]),
  rolls: z.array(rollSchema.nullable().catch(null)),
});

type ExportedLog = z.infer<typeof exportSchema>;
type ExportedRoll = z.infer<typeof rollSchema>;

/** `50` from "Nikkor 50mm f/1.8". A zoom has no one answer. */
function focalLengthIn(lens: string | undefined): number | undefined {
  const match = lens && /(?:^|[^\d.\-–])(\d+(?:\.\d+)?)\s?mm\b/i.exec(lens);
  return match ? Number(match[1]) : undefined;
}

/** An instant on this computer's clock: the app stores no time zone. */
function timeOfInstant(value: string | undefined): PhotoTime | undefined {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? photoTimeOf(date) : undefined;
}

/** In order, and only the first of frames that share a number. */
function tidyFrames(frames: readonly LogFrame[]): LogFrame[] {
  const byNumber = new Map<number, LogFrame>();
  for (const frame of frames) {
    if (!byNumber.has(frame.number)) byNumber.set(frame.number, frame);
  }
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
}

function rollFromJson(
  roll: ExportedRoll,
  { cameras, lenses }: ExportedLog
): LogRoll {
  const camera = cameras.find(({ id }) => id === roll.cameraId);
  const frames = roll.shots.flatMap((shot): LogFrame[] => {
    if (!shot) return [];
    const focalLength = shot.lensId
      ? lenses.find(({ id }) => id === shot.lensId)?.focalLength
      : camera?.fixedLens?.focalLength;
    return [
      {
        number: shot.frameNumber,
        takenAt: timeOfInstant(shot.takenAt),
        aperture: shot.aperture,
        shutterSeconds: shot.shutterSpeed,
        lens: shot.lensName,
        focalLength: focalLength ?? focalLengthIn(shot.lensName),
        notes: shot.notes,
        place: shot.place,
        location: shot.location,
      },
    ];
  });
  const date = timeOfInstant(roll.startedAt)?.local.slice(0, 10);
  const name = roll.name ?? roll.filmStockName ?? 'Roll';
  return {
    id: roll.id,
    label: [name, roll.cameraName, date].filter(Boolean).join(', '),
    film: roll.filmStockName ?? roll.name,
    camera: roll.cameraName,
    cameraMaker: camera?.brand,
    iso: roll.iso,
    date,
    notes: roll.notes,
    frames: tidyFrames(frames),
  };
}

/** Records of an RFC 4180 file. */
function parseCsv(source: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\n|\r|$)/g;
  while (field.lastIndex < source.length) {
    const start = field.lastIndex;
    const match = field.exec(source);
    if (match?.index !== start) return []; // A stray quote
    record.push(match[1]?.replace(/""/g, '"') ?? match[2] ?? '');
    if (match[3] !== ',') {
      records.push(record);
      record = [];
    } else if (field.lastIndex === source.length) {
      record.push('');
    }
  }
  if (record.length > 0) records.push(record);
  return records;
}

/** The app guards text that a spreadsheet would run as a formula. */
const unguard = (value: string) =>
  value.replace(/^'(?=[=@\t\r]|[+-][A-Za-z(=])/, '');

const csvText = z.string().transform(unguard).pipe(text);
const csvNumber = z
  .string()
  .trim()
  .min(1)
  .transform(Number)
  .pipe(z.number().finite());
const csvTime = z
  .string()
  .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/)
  .transform((value): PhotoTime => ({
    local: value.slice(0, 19),
    offset: value.slice(19),
  }));

const csvRowSchema = z.object({
  Frame: csvNumber.pipe(frameNumber),
  'Taken at (local ISO 8601)': lenient(csvTime),
  Aperture: lenient(csvNumber.pipe(positive)),
  'Shutter (s)': lenient(csvNumber.pipe(positive)),
  ISO: lenient(csvNumber.pipe(positive)),
  Lens: lenient(csvText),
  Place: lenient(csvText),
  Latitude: lenient(csvNumber),
  Longitude: lenient(csvNumber),
  Notes: lenient(csvText),
});

/** Columns that only this export has, side by side. */
const CSV_MARKS = ['Frame', 'Taken at (local ISO 8601)', 'Shutter (s)'];

function rollFromCsv(source: string): LogRoll | null {
  const [header = [], ...records] = parseCsv(source);
  if (!CSV_MARKS.every((name) => header.includes(name))) return null;
  const rows = records.flatMap((record) => {
    const row = csvRowSchema.safeParse(
      Object.fromEntries(header.map((name, i) => [name, record[i]]))
    );
    return row.success ? [row.data] : [];
  });
  const frames = tidyFrames(
    rows.map((row) => ({
      number: row.Frame,
      takenAt: row['Taken at (local ISO 8601)'],
      aperture: row.Aperture,
      shutterSeconds: row['Shutter (s)'],
      lens: row.Lens,
      focalLength: focalLengthIn(row.Lens),
      notes: row.Notes,
      place: row.Place,
      location: locationSchema.safeParse({
        latitude: row.Latitude,
        longitude: row.Longitude,
      }).data,
    }))
  );
  return {
    id: 'csv',
    label: 'Roll',
    iso: rows.find((row) => row.ISO)?.ISO,
    date: frames
      .flatMap(({ takenAt }) => (takenAt ? [takenAt.local.slice(0, 10)] : []))
      .sort()[0],
    frames,
  };
}

/** The rolls in an exported film log, or null when the file is not one. */
export function readFilmLog(source: string): LogRoll[] | null {
  const body = source.replace(/^\uFEFF/, '');
  if (!body.trimStart().startsWith('{')) {
    const roll = rollFromCsv(body);
    return roll && [roll];
  }
  try {
    const log = exportSchema.safeParse(JSON.parse(body));
    return log.success
      ? log.data.rolls.flatMap((roll) =>
          roll ? [rollFromJson(roll, log.data)] : []
        )
      : null;
  } catch {
    return null;
  }
}

/** True when the log says where any frame was taken. */
export const hasPlaces = ({ frames }: LogRoll) =>
  frames.some(({ place, location }) => place || location);

/** The film speed a card field can hold. */
export const isoText = (iso: number | undefined) =>
  iso && parseIso(String(iso)) ? String(iso) : '';
