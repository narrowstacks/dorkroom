import {
  formatClock,
  formatTemperature,
  getFilmDisplayName,
  isHigherTemperature,
  type TemperatureUnit,
} from '@dorkroom/logic';
import type { FC, ReactNode } from 'react';

/** Format time as "Xm XXs" instead of decimal minutes */
// eslint-disable-next-line react-doctor/only-export-components -- intentional shared helper module for recipe-detail views; consumers import formatTime alongside DetailRow from here
export const formatTime = (minutes: number): string => {
  if (minutes < 1) {
    return `${Math.round(minutes * 60)}s`;
  }

  const wholeMinutes = Math.floor(minutes);
  const seconds = Math.round((minutes - wholeMinutes) * 60);
  if (seconds === 0) {
    return `${wholeMinutes}m`;
  }
  return `${wholeMinutes}m ${seconds.toString().padStart(2, '0')}s`;
};

/** Helper component for detail rows */
export const DetailRow: FC<{ label: string; value: ReactNode }> = ({
  label,
  value,
}) => (
  <div className="flex justify-between gap-6 text-sm">
    <span className="text-tertiary">{label}</span>
    <span className="text-right text-primary">{value}</span>
  </div>
);

/** Two hours or more with nothing left over: "480:00" is not how anyone says 8 hours. */
const wholeHours = (minutes: number): number | null =>
  minutes >= 120 && minutes % 60 === 0 ? minutes / 60 : null;

/** The big time and the unit beside it: "9:30" "minutes", or "8" "hours". */
// eslint-disable-next-line react-doctor/only-export-components -- same helper module as formatTime
export const timeWithUnit = (minutes: number) => {
  const hours = wholeHours(minutes);
  return hours
    ? { value: String(hours), unit: 'hours' }
    : { value: formatClock(minutes), unit: 'minutes' };
};

/** A time in a list row or chip, where "9:30" needs no unit: "8 h". */
// eslint-disable-next-line react-doctor/only-export-components -- same helper module as formatTime
export const shortTime = (minutes: number): string => {
  const hours = wholeHours(minutes);
  return hours ? `${hours} h` : formatClock(minutes);
};

/**
 * `formatClock` spelled out for a screen reader ("9:30" becomes "9 minutes 30
 * seconds"), so the spoken and the shown time share one rounding.
 */
// eslint-disable-next-line react-doctor/only-export-components -- same helper module as formatTime
export const spokenTime = (minutes: number): string => {
  const [m, s] = formatClock(minutes).split(':').map(Number);
  const unit = (count: number, noun: string) =>
    `${count} ${noun}${count === 1 ? '' : 's'}`;
  const hours = wholeHours(minutes);
  if (hours) return unit(hours, 'hour');
  return [m > 0 && unit(m, 'minute'), (s > 0 || m === 0) && unit(s, 'second')]
    .filter(Boolean)
    .join(' ');
};

const THIRDS = ['', '⅓', '⅔'];

/**
 * Where a speed sits against the box speed: "box speed", "push +2", "pull -⅓".
 * To the nearest third of a stop, the steps film speeds and dials come in, so EI
 * 12500 on a 3200 film (1.97 stops) is the two-stop push its maker calls it.
 */
// eslint-disable-next-line react-doctor/only-export-components -- same helper module as formatTime
export const describeSpeed = (
  iso: number,
  boxIso: number | undefined
): string | null => {
  if (!boxIso) return null;
  if (iso === boxIso) return 'box speed';
  const thirds = Math.round(Math.log2(iso / boxIso) * 3);
  if (thirds === 0) return 'near box speed';
  const size = Math.abs(thirds);
  const stops = `${Math.floor(size / 3) || ''}${THIRDS[size % 3]}`;
  return thirds > 0 ? `push +${stops}` : `pull -${stops}`;
};

export interface RecipeTemperature {
  temperatureC: number;
  temperatureF: number;
}

/**
 * A temperature in the user's unit: "20°C". Fahrenheit converted from a whole
 * Celsius value rounds to a whole degree, because "75.2°F" claims a precision the
 * published 24°C never had.
 */
// eslint-disable-next-line react-doctor/only-export-components -- same helper module as formatTime
export const temperatureText = (
  { temperatureC, temperatureF }: RecipeTemperature,
  unit: TemperatureUnit
): string =>
  formatTemperature(
    unit === 'celsius'
      ? temperatureC
      : Number.isInteger(temperatureC)
        ? Math.round(temperatureF)
        : temperatureF,
    unit,
    { trimTrailingZero: true }
  );

/** What the temperature chip says: "High temp 24°C" or "Low temp 18°C". */
// eslint-disable-next-line react-doctor/only-export-components -- same helper module as formatTime
export const temperatureFlagText = (
  temperature: RecipeTemperature,
  unit: TemperatureUnit
): string =>
  `${isHigherTemperature(temperature.temperatureF) ? 'High' : 'Low'} temp ${temperatureText(temperature, unit)}`;

/** "Ilford HP5 Plus in Kodak XTOL". Names alone are ambiguous: several films are "100". */
// eslint-disable-next-line react-doctor/only-export-components -- same helper module as formatTime
export const recipeTitle = (
  film: { brand: string; name: string } | null | undefined,
  developer: { manufacturer: string; name: string } | null | undefined
): string => {
  const filmName = film
    ? `${film.brand} ${getFilmDisplayName(film)}`
    : 'Unknown film';
  const developerName = developer
    ? `${developer.manufacturer} ${developer.name}`
    : 'Unknown developer';
  return `${filmName} in ${developerName}`;
};
