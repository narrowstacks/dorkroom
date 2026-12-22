import {
  isHigherTemperature,
  isNonStandardTemperature,
  parseDilution,
  type TemperatureUnit,
} from '@dorkroom/logic';
import { ThermometerSnowflake, ThermometerSun } from 'lucide-react';
import type { FC, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import {
  type RecipeTemperature,
  temperatureText,
} from './recipe-detail-shared';

/**
 * Opaque, so the phone's page gradient does not wash the tiles out, with the
 * stronger of the two border tokens. A tile's own border, never the bare
 * `border` class, which the high-contrast theme repaints on every rounded
 * surface.
 */
const TILE =
  'flex min-w-0 flex-col gap-1 rounded-xl bg-[color:var(--color-surface-muted)] px-3 py-2.5 [border-width:1px] border-primary';

/**
 * Never cut off, and never split across lines: "1+3…" and "1+3 / 00" both read
 * as another dilution. The columns are sized to hold it (see the grid below).
 * Only a long typed note, such as "used undiluted", wraps.
 */
const isShortValue = (value: string | number) =>
  /^(\S{1,12}|\d+\s*[+:]\s*\d+)$/.test(String(value));

/** Wraps inside the tile, and never makes the tile wider than its value. */
const FITS_TILE = 'w-0 min-w-full';

const Tile: FC<{
  label: string;
  value: string | number;
  detail?: ReactNode;
  className?: string;
  /** For the label and value, on a tile whose tint needs its own text colour. */
  textClassName?: string;
  detailClassName?: string;
  /** Leave the tile to a sentence that already says the same thing. */
  hiddenFromScreenReaders?: boolean;
}> = ({
  label,
  value,
  detail,
  className,
  textClassName,
  detailClassName,
  hiddenFromScreenReaders,
}) => (
  <div
    aria-hidden={hiddenFromScreenReaders || undefined}
    className={cn(TILE, className)}
  >
    <dt
      className={cn(
        'text-xs font-semibold uppercase tracking-wide text-tertiary',
        textClassName
      )}
    >
      {label}
    </dt>
    <dd className="m-0 flex min-w-0 flex-col gap-0.5">
      <span
        className={cn(
          'block font-bold leading-tight tabular-nums text-primary',
          isShortValue(value)
            ? 'whitespace-nowrap text-xl @min-[22rem]:text-2xl'
            : 'text-base [overflow-wrap:anywhere]',
          textClassName
        )}
      >
        {value}
      </span>
      {detail && (
        <span
          className={cn(
            FITS_TILE,
            'flex items-center gap-1 text-xs font-medium text-secondary',
            detailClassName
          )}
        >
          {detail}
        </span>
      )}
    </dd>
  </div>
);

const dilutionDetail = (
  dilution: string,
  name: string | null
): string | null => {
  if (name) return name;
  const parsed = parseDilution(dilution);
  if (!parsed) return null;
  if (parsed.type === 'stock') return 'undiluted';
  return `${parsed.totalParts} parts total`;
};

/** Push and pull tint their tile; box speed and an unknown box speed stay plain. */
const speedTone = (iso: number, boxIso: number | undefined) => {
  if (!boxIso || iso === boxIso) return null;
  return iso > boxIso ? 'push' : 'pull';
};

const SPEED_TILE = {
  push: 'bg-recipe-push border-[color:var(--color-accent)]',
  pull: 'bg-recipe-pull border-[color:var(--color-secondary)]',
} as const;

export interface RecipeReadoutProps {
  /** `null` when it is no longer listed; the tile then says so. */
  dilution: string | null;
  /** The maker's name for it, "Dilution B", from `getNamedDilution`. */
  dilutionName?: string | null;
  shootingIso: number;
  /** The film's box speed, for push/pull. */
  boxIso: number | undefined;
  /** From `describeSpeed`: "box speed", "push +2". */
  speed: string | null;
  temperature: RecipeTemperature;
  unit: TemperatureUnit;
  className?: string;
}

/**
 * Dilution, EI and temperature: what you set up before pouring, as three
 * tiles beside the time. A tile is tinted only when its value is not the
 * default (a push or pull, a temperature off 20°C), so colour means "check
 * this". Words carry the same meaning for the one-colour themes.
 *
 * The temperature tile is hidden from screen readers: the time's sentence
 * already says it, with whether it is high or low.
 */
export const RecipeReadout: FC<RecipeReadoutProps> = ({
  dilution,
  dilutionName = null,
  shootingIso,
  boxIso,
  speed,
  temperature,
  unit,
  className,
}) => {
  const tone = speedTone(shootingIso, boxIso);
  const otherUnit: TemperatureUnit =
    unit === 'celsius' ? 'fahrenheit' : 'celsius';
  const isOffRoomTemperature = isNonStandardTemperature(
    temperature.temperatureF
  );
  const isHigher = isHigherTemperature(temperature.temperatureF);
  const TemperatureIcon = isHigher ? ThermometerSun : ThermometerSnowflake;

  // All of the tile's text, not only its detail: the darkroom and high-contrast
  // themes fill a warm tile with the colour the page's text has.
  const temperatureTextClass = isOffRoomTemperature
    ? isHigher
      ? 'text-[color:var(--color-temp-high-text)]'
      : 'text-[color:var(--color-temp-low-text)]'
    : undefined;

  return (
    <dl
      className={cn(
        'm-0 grid grid-cols-[repeat(3,minmax(min-content,1fr))] gap-2',
        className
      )}
    >
      <Tile
        label="Dilution"
        value={dilution ?? 'Unknown'}
        detail={
          dilution ? dilutionDetail(dilution, dilutionName) : 'no longer listed'
        }
      />
      <Tile
        label="EI"
        value={shootingIso}
        detail={speed}
        className={tone ? SPEED_TILE[tone] : undefined}
        detailClassName={tone ? 'text-primary' : undefined}
      />
      <Tile
        hiddenFromScreenReaders
        label="Temp"
        value={temperatureText(temperature, unit)}
        detail={
          isOffRoomTemperature ? (
            <>
              <TemperatureIcon className="size-3.5 shrink-0" />
              <span className="min-w-0">
                {isHigher ? 'High' : 'Low'} ·{' '}
                {temperatureText(temperature, otherUnit)}
              </span>
            </>
          ) : (
            temperatureText(temperature, otherUnit)
          )
        }
        className={
          isOffRoomTemperature
            ? isHigher
              ? 'darkroom-invert-icon bg-[color:var(--color-temp-high-bg)] border-[color:var(--color-temp-high-border)] [border-style:var(--temp-high-border-style)]'
              : 'bg-[color:var(--color-temp-low-bg)] border-[color:var(--color-temp-low-border)] [border-style:var(--temp-low-border-style)]'
            : undefined
        }
        textClassName={temperatureTextClass}
        detailClassName={temperatureTextClass}
      />
    </dl>
  );
};
