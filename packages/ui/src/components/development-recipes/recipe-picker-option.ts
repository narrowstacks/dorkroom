import {
  type DevelopmentCombinationView,
  getKnownCombinationDilution,
  isNonStandardTemperature,
  recipeIdOf,
  type RecipeRow,
  sameDilution,
  type TemperatureUnit,
} from '@dorkroom/logic';
import {
  describeSpeed,
  type RecipeTemperature,
  shortTime,
  spokenTime,
  temperatureFlagText,
  temperatureText,
} from './recipe-detail-shared';

/**
 * One row of a recipe list, search result or picker. `value`, `label` and
 * `detail` line up with the logic package's `RecipeOption`, so film and
 * developer options pass straight in.
 */
export interface RecipePickerOption {
  value: string;
  /** Main line. A picker's filter matches this and nothing else. */
  label: string;
  /** Small second line, such as "12 recipes". */
  detail?: string;
  /** Formatted development time, shown at the row's end. */
  time?: string;
  /** Draws the high or low temperature chip when it is not room temperature. */
  temperature?: RecipeTemperature;
  /** Plain text for a room-temperature row that still needs saying, "at 20°C". */
  temperatureNote?: string;
  isCustom?: boolean;
  /** Spoken name. Falls back to the visible lines. */
  accessibleName?: string;
}

export interface RecipeRowOptionSettings {
  unit: TemperatureUnit;
  /** The film's box speed, so a row can read "box speed" or "push +1". */
  boxIso?: number;
}

/** The chip's words for a recipe away from 20°C, for building a spoken name. */
const spokenTemperature = (
  temperature: RecipeTemperature,
  unit: TemperatureUnit
): string =>
  isNonStandardTemperature(temperature.temperatureF)
    ? temperatureFlagText(temperature, unit)
    : temperatureText(temperature, unit);

export const spokenRecipeName = (parts: {
  title: string;
  minutes: number;
  temperature: RecipeTemperature;
  unit: TemperatureUnit;
  isCustom: boolean;
  extra?: string;
}): string =>
  [
    parts.title,
    spokenTime(parts.minutes),
    spokenTemperature(parts.temperature, parts.unit),
    parts.isCustom && 'custom recipe',
    parts.extra,
  ]
    .filter(Boolean)
    .join(', ');

const UNKNOWN_DILUTION = 'Dilution not known';

/**
 * A recipe as a row headed by its film and developer. `showRoomTemperature` puts
 * a 20°C recipe's temperature on the second line; anything else gets the chip
 * alone, so it is never said twice.
 */
export function titledRecipeToOption({
  view,
  title,
  dilution,
  unit,
  showRoomTemperature = false,
}: {
  view: DevelopmentCombinationView;
  title: string;
  /** Null when not known, which the row says. */
  dilution: string | null;
  unit: TemperatureUnit;
  showRoomTemperature?: boolean;
}): RecipePickerOption {
  const { combination, source } = view;
  const speed = `EI ${combination.shootingIso}`;
  const recipe = `${dilution ?? UNKNOWN_DILUTION}, ${speed}`;
  const isCustom = source === 'custom';
  return {
    value: recipeIdOf(view),
    label: title,
    detail:
      showRoomTemperature && !isNonStandardTemperature(combination.temperatureF)
        ? `${recipe}, ${temperatureText(combination, unit)}`
        : recipe,
    time: shortTime(combination.timeMinutes),
    temperature: combination,
    isCustom,
    accessibleName: spokenRecipeName({
      title: `${title}, ${recipe}`,
      minutes: combination.timeMinutes,
      temperature: combination,
      unit,
      isCustom,
    }),
  };
}

/** Where a row comes from: a custom recipe's name, or the source's site. */
const sourceOf = ({ view }: RecipeRow): string => {
  if (view.source === 'custom') return view.combination.name ?? '';
  try {
    // Not URL.canParse: supported browsers start before it (Chrome 120).
    return new URL(view.combination.infoSource ?? '').hostname.replace(
      /^www\./,
      ''
    );
  } catch {
    return '';
  }
};

/**
 * What tells apart rows with one dilution and EI: their sources, numbered when
 * one source lists the pair twice. A custom recipe always shows its name.
 */
function rowDetails(rows: readonly RecipeRow[]): (string | undefined)[] {
  return rows.map((row) => {
    const source = sourceOf(row);
    const peers = rows.filter(
      (other) =>
        other.view.combination.shootingIso ===
          row.view.combination.shootingIso &&
        sameDilution(other.dilution, row.dilution)
    );
    const twins = peers.filter((other) => sourceOf(other) === source);
    if (twins.length > 1) {
      const place = `${twins.indexOf(row) + 1} of ${twins.length}`;
      return source ? `${source}, ${place}` : `Listing ${place}`;
    }
    const isCustom = row.view.source === 'custom';
    return (peers.length > 1 || isCustom) && source ? source : undefined;
  });
}

/**
 * The temperature to say once above a list, when it is not 20°C and two or more
 * rows are at it: the open recipe's, which every row not marked
 * `temperatureDiffers` shares.
 */
export function sharedRowTemperature(
  rows: readonly RecipeRow[]
): RecipeTemperature | null {
  const [first, ...rest] = rows
    .filter(({ temperatureDiffers }) => !temperatureDiffers)
    .map(({ view }) => view.combination);
  const isShared =
    rest.length > 0 &&
    isNonStandardTemperature(first.temperatureF) &&
    rest.every(({ temperatureC }) => temperatureC === first.temperatureC);
  return isShared ? first : null;
}

/**
 * `getRecipeRows` output as rows to draw. A recipe away from 20°C gets the chip,
 * unless `SharedTemperatureNote` says it above the list; a 20°C row only says so
 * when the current recipe is at another temperature (`temperatureDiffers`).
 */
export function recipeRowsToPickerOptions(
  rows: readonly RecipeRow[],
  { unit, boxIso }: RecipeRowOptionSettings
): RecipePickerOption[] {
  const details = rowDetails(rows);
  const isShared = sharedRowTemperature(rows) !== null;
  return rows.map(({ view, temperatureDiffers }, index) => {
    const { combination } = view;
    const label = [
      getKnownCombinationDilution(combination, view.developer) ??
        UNKNOWN_DILUTION,
      `EI ${combination.shootingIso}`,
      describeSpeed(combination.shootingIso, boxIso),
    ]
      .filter(Boolean)
      .join(', ');
    const isCustom = view.source === 'custom';
    const detail = details[index];
    return {
      value: recipeIdOf(view),
      label,
      detail,
      time: shortTime(combination.timeMinutes),
      temperature: isShared && !temperatureDiffers ? undefined : combination,
      temperatureNote:
        temperatureDiffers &&
        !isNonStandardTemperature(combination.temperatureF)
          ? `at ${temperatureText(combination, unit)}`
          : undefined,
      isCustom,
      accessibleName: spokenRecipeName({
        title: label,
        minutes: combination.timeMinutes,
        temperature: combination,
        unit,
        isCustom,
        extra: detail,
      }),
    };
  });
}
