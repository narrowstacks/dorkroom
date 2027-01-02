import {
  CALCULATED_TIME_RANGE,
  type CalculationSource,
  convertEnteredTemperature,
  type DevelopmentCombinationView,
  formatTemperature,
  getTimeAtTemperature,
  ILFORD_TEMPERATURE_CHART_URL,
  STANDARD_TEMP_C,
  STANDARD_TEMP_F,
  type TemperatureUnit,
  type TimeAtTemperature,
  useDebounce,
} from '@dorkroom/logic';
import { ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import { type FC, useId, useRef, useState } from 'react';
import { useTemperature } from '../../contexts/temperature-context';
import { cn } from '../../lib/cn';
import { NumberInput } from '../number-input';
import {
  shortTime,
  spokenTime,
  temperatureText,
  timeWithUnit,
} from './recipe-detail-shared';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]';

/** Typing "24" passes through "2", which would be announced as out of range. */
const SETTLE_MS = 400;

interface TemperatureDraft {
  text: string;
  unit: TemperatureUnit;
}

/** What was typed, and whether the section is open. */
export interface CalculatedTimeEntry extends TemperatureDraft {
  isOpen: boolean;
}

/** The typed text in the unit now chosen, so the C/F switch keeps the entry. */
const draftIn = ({ text, unit }: TemperatureDraft, shown: TemperatureUnit) =>
  unit === shown || text.trim() === ''
    ? text
    : String(convertEnteredTemperature({ value: Number(text), unit }, shown));

type DeclineReason = Extract<TimeAtTemperature, { kind: 'declined' }>['reason'];

const declineText = (reason: DeclineReason, unit: TemperatureUnit): string => {
  const { min, max } = CALCULATED_TIME_RANGE[unit];
  const standard = formatTemperature(
    unit === 'celsius' ? STANDARD_TEMP_C : STANDARD_TEMP_F,
    unit,
    { trimTrailingZero: true }
  );
  switch (reason) {
    case 'process':
      return "Ilford's chart is for black and white development only.";
    case 'no-20c-time':
      return `No time is published at ${standard} for this dilution and speed, and Ilford's chart starts from one.`;
    case 'conflicting-20c-times':
      return `More than one time is published at ${standard} for this dilution and speed. Open the one you use to calculate from it.`;
    case 'base-out-of-range':
      return `Ilford's chart only covers times from 4:00 to 25:00 at ${standard}.`;
    case 'temperature-out-of-range':
      return `Ilford's chart only covers ${min} to ${formatTemperature(max, unit, { trimTrailingZero: true })}.`;
    case 'chart-blank':
      return "Ilford's chart gives no time here: development would be too short.";
  }
};

export interface CalculatedTimeProps {
  /** From `getCalculationSource`. */
  source: CalculationSource;
  /** Opens the recipe published at the temperature typed. */
  onSelectRecipe: (view: DevelopmentCombinationView) => void;
  /** Where to start from: the page keeps it, so a layout change does not reset it. */
  initialEntry?: CalculatedTimeEntry;
  onEntryChange?: (entry: CalculatedTimeEntry) => void;
}

/**
 * A time for a temperature nobody published, from Ilford's chart. Closed until
 * asked for. The result says "Calculated", has a heavy dashed edge that no
 * published time has, and never reaches the big time, a chip or a link.
 */
export const CalculatedTime: FC<CalculatedTimeProps> = ({
  source,
  onSelectRecipe,
  initialEntry,
  onEntryChange,
}) => {
  const { unit } = useTemperature();
  const [entry, setEntry] = useState<CalculatedTimeEntry>(
    initialEntry ?? { isOpen: false, text: '', unit }
  );
  const { isOpen } = entry;
  const settledEntry = useDebounce(entry, SETTLE_MS);
  const updateEntry = (next: CalculatedTimeEntry) => {
    setEntry(next);
    onEntryChange?.(next);
  };
  const toggleRef = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const bodyId = useId();

  // Color and unknown chemistry must not be offered a time at all.
  if (source.kind === 'declined' && source.reason === 'process') return null;

  const { min, max } = CALCULATED_TIME_RANGE[unit];
  const symbol = unit === 'celsius' ? '°C' : '°F';
  const settledText = draftIn(settledEntry, unit);
  const entered =
    settledText.trim() === '' ? null : { value: Number(settledText), unit };
  const result = entered && getTimeAtTemperature(source, entered);
  const at =
    entered &&
    formatTemperature(entered.value, unit, { trimTrailingZero: true });
  const Chevron = isOpen ? ChevronDown : ChevronRight;

  return (
    <div>
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? bodyId : undefined}
        onClick={() => updateEntry({ ...entry, isOpen: !isOpen })}
        className={cn(
          'inline-flex min-h-11 items-center gap-1.5 rounded-xl text-left text-sm font-medium text-secondary hover:text-primary',
          FOCUS_RING
        )}
      >
        <Chevron aria-hidden="true" className="size-4 shrink-0" />
        Working at another temperature?
      </button>
      {isOpen && (
        <div id={bodyId} className="flex flex-col gap-3 pt-1">
          {source.kind === 'declined' ? (
            <p className="m-0 text-sm text-secondary">
              {declineText(source.reason, unit)}
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <label htmlFor={inputId} className="font-medium text-primary">
                Your temperature
              </label>
              <span className="flex items-center gap-2 text-primary">
                <NumberInput
                  id={inputId}
                  value={draftIn(entry, unit)}
                  onChangeText={(text) => updateEntry({ isOpen, text, unit })}
                  inputTitle={`Your temperature in ${symbol}`}
                  className="min-h-11 text-base"
                />
                {symbol}
              </span>
              <span className="text-tertiary">
                {min} to {max}
                {symbol}
              </span>
            </div>
          )}
          {/* Mounted while empty: a live region added with its text can be skipped. */}
          <output className="block text-sm text-secondary empty:hidden">
            {result?.kind === 'declined' && declineText(result.reason, unit)}
            {result?.kind === 'published' &&
              `${shortTime(result.view.combination.timeMinutes)} is ${
                result.view.source === 'custom' ? 'your own time' : 'published'
              } at ${at}${result.isCurrent ? ', shown above.' : ', so there is nothing to calculate.'}`}
            {result?.kind === 'calculated' && (
              <CalculatedResult result={result} at={at ?? ''} unit={unit} />
            )}
          </output>
          {result?.kind === 'published' && !result.isCurrent && (
            <button
              type="button"
              onClick={() => {
                // This button goes away once its recipe is open.
                toggleRef.current?.focus();
                onSelectRecipe(result.view);
              }}
              className={cn(
                'inline-flex min-h-11 items-center self-start rounded-xl border-1 border-primary px-4 text-sm font-medium text-primary transition-colors hoverable-action-btn',
                FOCUS_RING
              )}
            >
              Open the {temperatureText(result.view.combination, unit)} recipe
            </button>
          )}
          <a
            href={ILFORD_TEMPERATURE_CHART_URL}
            target="_blank"
            rel="noreferrer"
            className={cn(
              'inline-flex min-h-11 items-center gap-1 self-start rounded-lg text-sm text-secondary underline underline-offset-4',
              FOCUS_RING
            )}
          >
            Ilford's temperature chart
            <ExternalLink aria-hidden="true" className="size-3" />
          </a>
        </div>
      )}
    </div>
  );
};

const CalculatedResult: FC<{
  result: Extract<TimeAtTemperature, { kind: 'calculated' }>;
  at: string;
  unit: TemperatureUnit;
}> = ({ result: { timeMinutes, base, isUnevenRisk }, at, unit }) => {
  const time = timeWithUnit(timeMinutes);
  const { combination } = base;
  const baseKind = base.source === 'custom' ? 'your own' : 'the published';
  const baseTemperature = temperatureText(combination, unit);
  return (
    <span className="flex flex-col gap-1 py-1 pl-4 [border-left:4px_dashed_var(--color-text-primary)]">
      <span className="sr-only">
        Calculated, not published: {spokenTime(timeMinutes)} at {at}, from{' '}
        {baseKind} {spokenTime(combination.timeMinutes)} at {baseTemperature}.
      </span>
      <span aria-hidden="true" className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-primary">
          Calculated, not published
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2 text-primary">
          <span className="text-3xl font-bold leading-none tabular-nums">
            {time.value}
          </span>
          <span className="text-base">
            {time.unit} at {at}
          </span>
        </span>
        <span>
          From {baseKind} {shortTime(combination.timeMinutes)} at{' '}
          {baseTemperature}
        </span>
      </span>
      {isUnevenRisk && (
        <span className="font-medium text-primary">
          Under 5:00, development can be uneven. A cooler temperature gives a
          longer time.
        </span>
      )}
    </span>
  );
};
