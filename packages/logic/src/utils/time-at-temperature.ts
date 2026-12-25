import type { Developer } from '@dorkroom/api';
import {
  ILFORD_CHART_ROWS,
  ILFORD_CHART_TEMPERATURES,
} from '../constants/ilford-temperature-chart';
import type { DevelopmentCombinationView } from '../types/development-recipe-view';
import { getKnownCombinationDilution } from './combination-dilution';
import { filmSupportsRecipes } from './film-recipes';
import {
  getTemperatureChoices,
  recipeIdOf,
  type RecipeIndex,
  recipesAtSameMixAndSpeed,
} from './recipe-selection';
import {
  isNonStandardTemperature,
  roundTemperature,
  STANDARD_TEMP_C,
  STANDARD_TEMP_TOLERANCE_F,
  type TemperatureUnit,
  toCelsius,
  toFahrenheit,
} from './temperature';

type RecipeView = DevelopmentCombinationView;

/** A temperature as typed, in the unit it was typed in. */
export interface EnteredTemperature {
  value: number;
  unit: TemperatureUnit;
}

/** Why a recipe has no time to calculate from, whatever the temperature. */
export type CalculationBaseDecline =
  /** Not known to be plain black and white development. Offer nothing. */
  'process' | 'no-20c-time' | 'conflicting-20c-times' | 'base-out-of-range';

export type CalculationSource =
  | {
      kind: 'ready';
      /** The recipe whose 20°C time is the starting point. */
      base: RecipeView;
      current: RecipeView;
      /** Every recipe at this dilution and EI, for finding a published time. */
      recipes: readonly RecipeView[];
    }
  | { kind: 'declined'; reason: CalculationBaseDecline };

export type TimeAtTemperature =
  | { kind: 'published'; view: RecipeView; isCurrent: boolean }
  | {
      kind: 'calculated';
      timeMinutes: number;
      base: RecipeView;
      /** Under 5:00, where the chart warns of uneven development. */
      isUnevenRisk: boolean;
    }
  | {
      kind: 'declined';
      reason:
        CalculationBaseDecline | 'temperature-out-of-range' | 'chart-blank';
    };

const UNEVEN_BELOW_SECONDS = 5 * 60;
const CHART_STEP_SECONDS = 15;

const CHART_SECONDS = ILFORD_CHART_ROWS.map((row) =>
  row.map((time) => {
    if (time === null) return null;
    const [minutes, seconds] = time.split(':').map(Number);
    return minutes * 60 + seconds;
  })
);
const COLUMN_CELSIUS = ILFORD_CHART_TEMPERATURES.map(({ celsius }) => celsius);
const BASE_COLUMN = COLUMN_CELSIUS.indexOf(STANDARD_TEMP_C);
const BASE_SECONDS = CHART_SECONDS.map((row) => row[BASE_COLUMN] ?? 0);

const COOLEST = ILFORD_CHART_TEMPERATURES[0];
const WARMEST = ILFORD_CHART_TEMPERATURES[ILFORD_CHART_TEMPERATURES.length - 1];

/** Temperatures the chart covers, with whole-degree limits to show in each unit. */
export const CALCULATED_TIME_RANGE = {
  celsius: { min: COOLEST.celsius, max: WARMEST.celsius },
  fahrenheit: {
    min: COOLEST.fahrenheit,
    max: Math.round(toFahrenheit(WARMEST.celsius)),
  },
} as const;

/** Where `value` falls between two entries of an ascending list, or null outside it. */
function bracket(values: readonly number[], value: number) {
  const high = values.findIndex((entry) => entry >= value);
  if (high === -1 || (high === 0 && values[0] !== value)) return null;
  if (values[high] === value) return { low: high, high, fraction: 0 };
  const low = high - 1;
  return {
    low,
    high,
    fraction: (value - values[low]) / (values[high] - values[low]),
  };
}

const between = (low: number, high: number, fraction: number) =>
  low + (high - low) * fraction;

export type ChartTime =
  | { kind: 'time'; timeMinutes: number }
  | {
      kind: 'declined';
      reason: 'base-out-of-range' | 'temperature-out-of-range' | 'chart-blank';
    };

/**
 * Ilford's time for a 20°C time at another temperature. A chart row and column
 * give the printed cell. Anything between is interpolated from the cells around
 * it and rounded to 15 seconds, as the chart is. Never extrapolates, and one
 * blank cell among those needed means no time.
 */
export function chartTimeAt(
  baseMinutes: number,
  temperatureC: number
): ChartTime {
  const row = bracket(BASE_SECONDS, Math.round(baseMinutes * 60));
  if (!row) return { kind: 'declined', reason: 'base-out-of-range' };
  const column = bracket(COLUMN_CELSIUS, temperatureC);
  if (!column) return { kind: 'declined', reason: 'temperature-out-of-range' };

  const lowCool = CHART_SECONDS[row.low][column.low];
  const lowWarm = CHART_SECONDS[row.low][column.high];
  const highCool = CHART_SECONDS[row.high][column.low];
  const highWarm = CHART_SECONDS[row.high][column.high];
  if (
    lowCool === null ||
    lowWarm === null ||
    highCool === null ||
    highWarm === null
  ) {
    return { kind: 'declined', reason: 'chart-blank' };
  }
  const seconds = between(
    between(lowCool, lowWarm, column.fraction),
    between(highCool, highWarm, column.fraction),
    row.fraction
  );
  const steps = Math.round(seconds / CHART_STEP_SECONDS);
  return { kind: 'time', timeMinutes: (steps * CHART_STEP_SECONDS) / 60 };
}

/**
 * The Celsius a typed temperature stands for. Whole Fahrenheit is read as the
 * whole Celsius it is the usual name for, so 75°F is the chart's (and a
 * recipe's) 24°C and not 23.9°C. The chart itself calls 27°C 80°F.
 */
export function enteredTemperatureToCelsius({
  value,
  unit,
}: EnteredTemperature): number {
  if (unit === 'celsius') return value;
  const column = ILFORD_CHART_TEMPERATURES.find(
    ({ fahrenheit }) => fahrenheit === value
  );
  if (column) return column.celsius;
  const exact = toCelsius(value);
  const whole = Math.round(exact);
  if (Math.round(toFahrenheit(whole)) === value) return whole;
  // 64.2°F is inside the 64 to 81°F shown, but a hair under an exact 18°C.
  const { min, max } = CALCULATED_TIME_RANGE.fahrenheit;
  return value > min && value < max
    ? Math.min(WARMEST.celsius, Math.max(COOLEST.celsius, exact))
    : exact;
}

/** A typed temperature in the other unit, whole where the original was. */
export function convertEnteredTemperature(
  entered: EnteredTemperature,
  unit: TemperatureUnit
): number {
  if (entered.unit === unit) return entered.value;
  const celsius = enteredTemperatureToCelsius(entered);
  if (unit === 'celsius') return roundTemperature(celsius);
  const fahrenheit = toFahrenheit(celsius);
  return Number.isInteger(celsius)
    ? Math.round(fahrenheit)
    : roundTemperature(fahrenheit);
}

/**
 * Two-bath developers in the catalogue. Bath A only soaks in, so their time does
 * not follow temperature the way the chart does. Listed by slug because their
 * descriptions cannot be told from "it is not a two-bath process".
 */
const TWO_BATH_DEVELOPERS: ReadonlySet<string> = new Set([
  'acufine-diafine',
  'moersch-mzb',
  'thornton-dixactol-ultra',
]);

/** Color processes hold one temperature, and a monobath fixes as it develops. */
const OTHER_PROCESS =
  /\bcs?-?41\b|\be-?6\b|\becn(?:-?2)?\b|\bra-?4\b|\bdf-?96\b|\bmono-?bath|\bcolou?r (?:negative|slide|reversal|film|developer|process)/i;

const namesOtherProcess = (...texts: Array<string | null | undefined>) =>
  texts.some((text) => !!text && OTHER_PROCESS.test(text));

/**
 * Whether the chart applies to a catalogue developer. The catalogue has no
 * process field, so this reads what the entry says about itself.
 */
export function isChartDeveloper(
  developer: Pick<
    Developer,
    'slug' | 'name' | 'description' | 'mixingInstructions' | 'notes'
  >
): boolean {
  return (
    !TWO_BATH_DEVELOPERS.has(developer.slug) &&
    !namesOtherProcess(
      developer.name,
      developer.description,
      developer.mixingInstructions,
      developer.notes
    )
  );
}

/**
 * Find the 20°C time to calculate from: the open recipe's own, or the one the
 * pair publishes at the same dilution and EI. A custom recipe's time counts as
 * published. Declines for color film, for a developer that is not in the
 * catalogue (its chemistry is unknown), and for one the chart does not suit.
 * Looks past any scope filter, so a published time is never missed.
 */
export function getCalculationSource(
  index: RecipeIndex,
  current: RecipeView
): CalculationSource {
  const { combination, developer: ownDeveloper } = current;
  const keys = index.keysById.get(recipeIdOf(current));
  const film = keys && index.films.get(keys.filmKey)?.film;
  const developer = keys && index.developers.get(keys.developerKey);
  if (
    !film ||
    !filmSupportsRecipes(film) ||
    !developer ||
    developer.isCustom ||
    !isChartDeveloper(developer.developer) ||
    namesOtherProcess(combination.name, combination.notes)
  ) {
    return { kind: 'declined', reason: 'process' };
  }

  const pair = index.allPairs.get(keys.filmKey)?.get(keys.developerKey) ?? [];
  // Two unknown dilutions need not be the same one.
  const recipes =
    getKnownCombinationDilution(combination, ownDeveloper) === null
      ? [current]
      : recipesAtSameMixAndSpeed(pair, current);

  const isAt20C = (view: RecipeView) =>
    !isNonStandardTemperature(view.combination.temperatureF);
  const candidates = isAt20C(current) ? [current] : recipes.filter(isAt20C);
  if (candidates.length === 0) {
    return { kind: 'declined', reason: 'no-20c-time' };
  }
  const base = candidates[0];
  const { timeMinutes } = base.combination;
  if (candidates.some((view) => view.combination.timeMinutes !== timeMinutes)) {
    return { kind: 'declined', reason: 'conflicting-20c-times' };
  }
  if (chartTimeAt(timeMinutes, STANDARD_TEMP_C).kind === 'declined') {
    return { kind: 'declined', reason: 'base-out-of-range' };
  }
  return { kind: 'ready', base, current, recipes };
}

/**
 * The time to use at a temperature: the published one when there is one, else
 * Ilford's chart applied to the 20°C time, else why there is none.
 */
export function getTimeAtTemperature(
  source: CalculationSource,
  entered: EnteredTemperature
): TimeAtTemperature {
  if (source.kind === 'declined') return source;
  const { base, current, recipes } = source;
  const celsius = enteredTemperatureToCelsius(entered);

  // A custom 75°F and a published 24°C both answer to "75°F"; nearest wins.
  const typedF =
    entered.unit === 'fahrenheit' ? entered.value : toFahrenheit(entered.value);
  const distance = ({ combination }: RecipeView) =>
    Math.abs(combination.temperatureF - typedF);
  const published = getTemperatureChoices(recipes, current)
    .filter(
      ({ view }) =>
        Math.min(
          distance(view),
          Math.abs(view.combination.temperatureF - toFahrenheit(celsius))
        ) <= STANDARD_TEMP_TOLERANCE_F
    )
    .toSorted((a, b) => distance(a.view) - distance(b.view))[0];
  if (published) {
    return {
      kind: 'published',
      view: published.view,
      isCurrent: published.isCurrent,
    };
  }

  const result = chartTimeAt(base.combination.timeMinutes, celsius);
  if (result.kind === 'declined') return result;
  const { timeMinutes } = result;
  return {
    kind: 'calculated',
    timeMinutes,
    base,
    isUnevenRisk: timeMinutes * 60 < UNEVEN_BELOW_SECONDS,
  };
}
