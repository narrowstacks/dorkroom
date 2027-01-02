import type { LogRoll } from './film-log';

/** When a picture was taken, on the clock of the place it was taken. */
export interface PhotoTime {
  /** `2026-11-13T15:04:05`, without a zone. */
  local: string;
  /** `-08:00`, when it is known. */
  offset?: string;
}

export interface PhotoLocation {
  latitude: number;
  longitude: number;
  altitudeMeters?: number;
}

/** What a saved file says about its picture, beside the pixels. */
export interface PhotoTags {
  /** What the picture is, in words: film, frame and notes. */
  caption?: string;
  cameraMaker?: string;
  cameraModel?: string;
  lens?: string;
  /** Millimetres. */
  focalLength?: number;
  /** The f-number. */
  aperture?: number;
  shutterSeconds?: number;
  iso?: number;
  takenAt?: PhotoTime;
  /** When the scanner read the frame. */
  scannedAt: PhotoTime;
  location?: PhotoLocation;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** An instant as this computer's wall clock showed it. */
export function photoTimeOf(date: Date): PhotoTime {
  const offset = -date.getTimezoneOffset();
  const zone = `${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
  return {
    local:
      `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
    offset: `${offset < 0 ? '-' : '+'}${zone}`,
  };
}

/**
 * Makers whose name people type in front of the model, so "Nikon FM2" can be
 * stored as a maker and a model. Any other camera is stored whole.
 */
const CAMERA_MAKERS = [
  'Agfa',
  'Argus',
  'Bronica',
  'Canon',
  'Contax',
  'Fujifilm',
  'Fujica',
  'Fuji',
  'Hasselblad',
  'Holga',
  'Kiev',
  'Kodak',
  'Konica',
  'Leica',
  'Lomography',
  'Mamiya',
  'Minolta',
  'Minox',
  'Nikon',
  'Olympus',
  'Pentax',
  'Polaroid',
  'Praktica',
  'Ricoh',
  'Rollei',
  'Topcon',
  'Voigtländer',
  'Yashica',
  'Zeiss Ikon',
  'Zenit',
];

/** A camera's name as the two fields files have for it. */
export function splitCamera(camera: string, knownMaker?: string) {
  const name = camera.trim();
  const maker = [...(knownMaker ? [knownMaker] : []), ...CAMERA_MAKERS].find(
    (candidate) => name.toLowerCase().startsWith(`${candidate} `.toLowerCase())
  );
  return maker
    ? { maker, model: name.slice(maker.length).trim() }
    : { maker: undefined, model: name };
}

/** The roll card, as typed. Empty strings are fields left alone. */
export interface RollDetails {
  film: string;
  camera: string;
  iso: string;
  /** `2026-11-13`. */
  date: string;
  notes: string;
}

const MAX_ISO = 1_000_000;

/** A film speed from what was typed, or undefined when it is not one. */
export function parseIso(text: string): number | undefined {
  const value = Number(text.trim());
  return Number.isInteger(value) && value > 0 && value <= MAX_ISO
    ? value
    : undefined;
}

/** Sentences from the parts that say something. */
const sentences = (parts: readonly (string | undefined)[]) =>
  parts
    .map((part) => part?.replace(/\s+/g, ' ').trim().replace(/\.+$/, ''))
    .filter(Boolean)
    .join('. ');

interface TagSources {
  roll: RollDetails;
  number: number;
  /** What the film log says about the roll and this frame. */
  log: LogRoll | null;
  /** Write where the frame was taken. */
  includeLocation: boolean;
  scannedAt: Date;
}

/** The tags of one frame: the roll card, and the film log where it has more. */
export function framePhotoTags({
  roll,
  number,
  log,
  includeLocation,
  scannedAt,
}: TagSources): PhotoTags {
  const frame = log?.frames.find((entry) => entry.number === number);
  const camera = splitCamera(roll.camera, log?.cameraMaker);
  return {
    caption: sentences([
      [roll.film.trim(), `frame ${number}`].filter(Boolean).join(', '),
      frame?.notes,
      roll.notes,
      includeLocation ? frame?.place : undefined,
    ]),
    cameraMaker: camera.maker,
    cameraModel: camera.model || undefined,
    lens: frame?.lens,
    focalLength: frame?.focalLength,
    aperture: frame?.aperture,
    shutterSeconds: frame?.shutterSeconds,
    iso: parseIso(roll.iso),
    takenAt:
      frame?.takenAt ??
      (roll.date ? { local: `${roll.date}T00:00:00` } : undefined),
    scannedAt: photoTimeOf(scannedAt),
    location: includeLocation ? frame?.location : undefined,
  };
}

/** Characters that one system or another refuses in a file name. */
const UNSAFE_IN_NAMES = /[\s\\/:*?"<>|%~#\u0000-\u001f]+/g;

/** `Portra-400_frame-07`: what a frame's file is called, before `.tif`. */
export function frameFileStem(film: string, number: number): string {
  const name = film
    .normalize('NFC')
    .replace(UNSAFE_IN_NAMES, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+/, '')
    .slice(0, 60)
    .replace(/[-.]+$/, '');
  return `${name || 'roll'}_frame-${pad(number)}`;
}
