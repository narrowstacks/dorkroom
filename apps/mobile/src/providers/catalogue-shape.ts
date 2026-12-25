// What a saved catalogue row looks like, field by field. The query persister
// uses it as its cache buster, because the saved catalogue never expires: a row
// written by an older build has to be dropped when this build reads different
// fields, or a screen could crash on a field that is not there.
//
// The types tie it to the API: adding, removing or retyping a field of `Film`,
// `Developer` or `Combination` fails to compile until it is listed here, and
// listing it changes the buster. The app version is deliberately not part of
// it, so an update that leaves the rows alone keeps the offline catalogue.
import type { Combination, Developer, Film } from '@dorkroom/api';

/** Whether two types are the same, so `'a' | 'b'` is not taken for `string`. */
type Is<T, U> = [T] extends [U] ? ([U] extends [T] ? true : false) : false;

/**
 * The name of a field's type. A type not listed resolves to `never`: add it. A
 * field narrowed to certain values is one, so name those values.
 */
type FieldKind<T> =
  Is<T, string> extends true
    ? 'string'
    : Is<T, number> extends true
      ? 'number'
      : Is<T, boolean> extends true
        ? 'boolean'
        : Is<T, string | null> extends true
          ? 'string | null'
          : Is<T, number | null> extends true
            ? 'number | null'
            : Is<T, string[]> extends true
              ? 'string[]'
              : Is<T, string[] | null> extends true
                ? 'string[] | null'
                : [T] extends [Array<infer Row extends object>]
                  ? readonly [RowFields<Row>]
                  : never;

type RowFields<T> = {
  readonly [K in keyof Required<T>]: FieldKind<T[K]>;
};

const FILM = {
  id: 'number',
  uuid: 'string',
  slug: 'string',
  brand: 'string',
  name: 'string',
  colorType: 'string',
  isoSpeed: 'number',
  grainStructure: 'string | null',
  description: 'string',
  manufacturerNotes: 'string[] | null',
  reciprocityFailure: 'string | null',
  discontinued: 'boolean',
  staticImageUrl: 'string | null',
  imageCredit: 'string | null',
  imageSourceUrl: 'string | null',
  aliases: [{ slug: 'string', name: 'string' }],
  baseFilmSlug: 'string | null',
  dateAdded: 'string',
  createdAt: 'string',
  updatedAt: 'string',
} as const satisfies RowFields<Film>;

const DEVELOPER = {
  id: 'number',
  uuid: 'string',
  slug: 'string',
  name: 'string',
  manufacturer: 'string',
  type: 'string',
  description: 'string',
  filmOrPaper: 'boolean',
  dilutions: [{ id: 'string', name: 'string', dilution: 'string' }],
  mixingInstructions: 'string | null',
  storageRequirements: 'string | null',
  safetyNotes: 'string | null',
  imageCredit: 'string | null',
  imageSourceUrl: 'string | null',
  notes: 'string | null',
  createdAt: 'string',
  updatedAt: 'string',
} as const satisfies RowFields<Developer>;

const COMBINATION = {
  id: 'number',
  uuid: 'string',
  name: 'string',
  filmStockId: 'string',
  filmSlug: 'string',
  developerId: 'string',
  developerSlug: 'string',
  shootingIso: 'number',
  dilutionId: 'string | null',
  customDilution: 'string | null',
  temperatureC: 'number',
  temperatureF: 'number',
  timeMinutes: 'number',
  agitationMethod: 'string',
  agitationSchedule: 'string | null',
  pushPull: 'number | null',
  tags: 'string[] | null',
  notes: 'string | null',
  infoSource: 'string | null',
  createdAt: 'string',
  updatedAt: 'string',
} as const satisfies RowFields<Combination>;

/**
 * Raise this when a field keeps its name and type but changes meaning (a unit,
 * an id format), which the types above cannot see. Every raise drops the saved
 * catalogue, so a phone that is offline after the update has no recipes until
 * it reconnects.
 */
const REVISION = 1;

/** Cache buster: saved rows are dropped when it differs from the stored one. */
export const CATALOGUE_BUSTER = JSON.stringify([
  REVISION,
  FILM,
  DEVELOPER,
  COMBINATION,
]);
