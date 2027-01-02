import { z } from 'zod';
import {
  isRealDate,
  parseIso,
  type PhotoLocation,
  type PhotoTime,
  photoTimeOf,
  plainText,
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
  /** False when the log stores bare instants, which are then read on this
   *  computer's clock. */
  hasTimeZones: boolean;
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

const text = z.string().transform((value) => plainText(value) || undefined);
const filmSpeed = z.number().positive();
// Wide enough for any camera, pinholes and night exposures included. Outside
// them a number is a slip, and some would not fit the file's fractions.
const aperture = z.number().min(0.5).max(1000);
const shutterSeconds = z
  .number()
  .min(1 / 100_000)
  .max(7 * 24 * 3600);
const focalLength = z.number().min(1).max(10_000);
const frameNumber = z.number().int().min(0).max(999);

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  altitudeMeters: lenient(z.number().min(-1000).max(100_000)),
});

const shotSchema = z.object({
  frameNumber,
  aperture: lenient(aperture),
  shutterSpeed: lenient(shutterSeconds),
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
  iso: lenient(filmSpeed),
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
        fixedLens: lenient(z.object({ focalLength: lenient(focalLength) })),
      })
    )
    .catch([]),
  lenses: z
    .array(z.object({ id: z.string(), focalLength: lenient(focalLength) }))
    .catch([]),
  rolls: z.array(rollSchema.nullable().catch(null)),
});

type ExportedLog = z.infer<typeof exportSchema>;
type ExportedRoll = z.infer<typeof rollSchema>;

/** `50` from "Nikkor 50mm f/1.8". A zoom has no one answer. */
function focalLengthIn(lens: string | undefined): number | undefined {
  const match = lens && /(?:^|[^\d.\-–])(\d+(?:\.\d+)?)\s?mm\b/i.exec(lens);
  return match ? focalLength.safeParse(Number(match[1])).data : undefined;
}

/** An instant on this computer's clock: the app stores no time zone. */
function timeOfInstant(value: string | undefined): PhotoTime | undefined {
  // `Date` would turn 30 February into 2 March.
  if (!value || !isRealDate(value.slice(0, 10))) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : photoTimeOf(date);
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
    const namedLength = focalLengthIn(shot.lensName);
    const lensLength = shot.lensId
      ? lenses.find(({ id }) => id === shot.lensId)?.focalLength
      : // The name was noted with the frame. The camera may have been edited since.
        shot.lensName
        ? namedLength
        : camera?.fixedLens?.focalLength;
    return [
      {
        number: shot.frameNumber,
        takenAt: timeOfInstant(shot.takenAt),
        aperture: shot.aperture,
        shutterSeconds: shot.shutterSpeed,
        lens: shot.lensName,
        focalLength: lensLength ?? namedLength,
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
    hasTimeZones: false,
    // Never the roll's own name, which is as likely to say where or who.
    film: roll.filmStockName,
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
  .regex(
    /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d[+-](?:0\d|1[0-4]):[0-5]\d$/
  )
  .refine((value) => isRealDate(value.slice(0, 10)))
  .transform((value): PhotoTime => ({
    local: value.slice(0, 19),
    offset: value.slice(19),
  }));

const csvRowSchema = z.object({
  Frame: csvNumber.pipe(frameNumber),
  'Taken at (local ISO 8601)': lenient(csvTime),
  Aperture: lenient(csvNumber.pipe(aperture)),
  'Shutter (s)': lenient(csvNumber.pipe(shutterSeconds)),
  ISO: lenient(csvNumber.pipe(filmSpeed)),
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
    hasTimeZones: true,
    iso: rows.find((row) => row.ISO)?.ISO,
    date: frames
      .flatMap(({ takenAt }) => (takenAt ? [takenAt.local.slice(0, 10)] : []))
      .sort()[0],
    frames,
  };
}

/** Far more than any log needs: 1,000 frames take under 1 MB. */
export const MAX_LOG_BYTES = 20_000_000;

/** The rolls in an exported film log, or null when the file is not one. */
export function readFilmLog(source: string): LogRoll[] | null {
  const body = source.replace(/^\uFEFF/, '');
  try {
    if (!body.trimStart().startsWith('{')) {
      // A quoted field of several megabytes overflows the browser's regular
      // expressions, which throw a RangeError.
      const roll = rollFromCsv(body);
      return roll && [roll];
    }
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
