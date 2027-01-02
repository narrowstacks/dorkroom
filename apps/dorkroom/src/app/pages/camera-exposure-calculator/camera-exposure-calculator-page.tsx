import {
  apertureToKey,
  type CameraExposureFormState,
  cameraExposureLink,
  type EquivalentExposure,
  EV_PRESETS,
  type ExposureComparison,
  type ExposureValueResult,
  formatAperture,
  formatShutterSpeed,
  isoToKey,
  type PresetWarning,
  shutterSpeedToKey,
  type SolveFor,
  STANDARD_APERTURES,
  STANDARD_ISOS,
  STANDARD_SHUTTER_SPEEDS,
  useCameraExposureCalculator,
} from '@dorkroom/logic';
import {
  getRouteAccent,
  getRouteIcon,
  ResultRow,
  Select,
  StatusAlert,
} from '@dorkroom/ui';
import {
  CalculatorCard,
  CalculatorLayout,
  CalculatorStat,
  ResultAnnouncer,
  spokenShutterSpeed,
  spokenStops,
} from '@dorkroom/ui/calculator';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { type FC, useCallback, useMemo, useState } from 'react';
import type { CalculatorLinkProps } from '../../../components/calculator-route';
import { trackEvent } from '../../lib/analytics/tracked-events';
import { useCalculatorAnalytics } from '../../lib/analytics/use-calculator-analytics';
import { useShareLink } from '../../lib/use-share-link';

const apertureOptions = STANDARD_APERTURES.map((a) => ({
  value: a.label,
  label: a.label,
}));

const shutterSpeedOptions = STANDARD_SHUTTER_SPEEDS.map((s) => ({
  value: s.label,
  label: s.label,
}));

const isoOptions = STANDARD_ISOS.map((i) => ({
  value: `ISO ${i.value}`,
  label: i.label,
}));

const solveForOptions: readonly { value: SolveFor; label: string }[] = [
  { value: 'shutterSpeed', label: 'Shutter Speed' },
  { value: 'aperture', label: 'Aperture' },
  { value: 'iso', label: 'ISO' },
];

// A Select hands its value back as a plain string, so the standard lists double
// as its decoder. An unlisted value leaves the current setting untouched.
const APERTURE_BY_OPTION = new Map<string, number>(
  STANDARD_APERTURES.map((a) => [a.label, a.value])
);
const SHUTTER_SPEED_BY_OPTION = new Map<string, number>(
  STANDARD_SHUTTER_SPEEDS.map((s) => [s.label, s.value])
);
const ISO_BY_OPTION = new Map<string, number>(
  STANDARD_ISOS.map((i) => [`ISO ${i.value}`, i.value])
);

/**
 * A marked scale's options plus the current value when it is not on the scale
 * (a link's f/3.5 or ISO 125), in order. Without it the picker would show its
 * first option while the result used the real value.
 */
function optionsWithCurrent(
  options: readonly { value: string; label: string }[],
  valueByOption: ReadonlyMap<string, number>,
  key: string,
  current: number
) {
  if (valueByOption.has(key)) return [...options];
  const [first, second] = valueByOption.values();
  const ascending = first < second;
  const after = [...valueByOption.values()].findIndex((value) =>
    ascending ? value > current : value < current
  );
  const at = after === -1 ? options.length : after;
  return [
    ...options.slice(0, at),
    { value: key, label: key },
    ...options.slice(at),
  ];
}

function toSolveFor(value: string): SolveFor | undefined {
  return solveForOptions.find((option) => option.value === value)?.value;
}

const HOW_TO_USE = [
  'Select your aperture, shutter speed, and ISO to see the current EV.',
  'Use the EV presets to set a scene brightness. Pick which value to solve for.',
  'Browse the equivalent exposures table for alternative settings at the same EV.',
  'Use the comparison section to see the stops difference between two exposures.',
];

const TIPS = [
  'EV (Exposure Value) describes scene brightness at ISO 100. Higher EV = brighter scene.',
  'The Sunny 16 rule: on a bright sunny day (EV 15), use f/16 at 1/ISO seconds.',
  'Each full stop doubles or halves the light — in aperture, shutter speed, or ISO.',
  'Equivalent exposures maintain the same amount of light hitting the film or sensor.',
];

interface EVPresetButtonProps {
  ev: number;
  label: string;
  description: string;
  onClick: (ev: number) => void;
}

const EVPresetButton: FC<EVPresetButtonProps> = ({
  ev,
  label,
  description,
  onClick,
}) => {
  const descId = `ev-preset-desc-${ev}`;
  return (
    <button
      type="button"
      onClick={() => onClick(ev)}
      className="rounded-lg px-3 py-2 text-left transition-colors border themed-button"
      title={description}
      aria-describedby={descId}
    >
      <span className="block text-sm font-medium">{label}</span>
      <span
        id={descId}
        className="block text-xs"
        style={{ color: 'var(--color-text-tertiary)' }}
      >
        EV {ev}
      </span>
    </button>
  );
};

/**
 * Screen-reader summary of the result: the EV with the settings that produce
 * it, plus the comparison when it is valid. Empty while the EV is invalid.
 */
function describeExposureResult(
  exposureValue: ExposureValueResult,
  values: CameraExposureFormState,
  comparison: ExposureComparison
): string {
  if (!exposureValue.isValid) return '';
  const summary = `EV ${exposureValue.ev} at ${formatAperture(values.aperture)}, ${spokenShutterSpeed(formatShutterSpeed(values.shutterSpeed))}, ISO ${values.iso}`;
  if (!comparison.isValid) return summary;
  return `${summary}. Stops difference ${spokenStops(comparison.stopsDifference)}`;
}

function EVResultCard({
  exposureValue,
  values,
}: {
  exposureValue: ExposureValueResult;
  values: CameraExposureFormState;
}) {
  return (
    <CalculatorCard
      title="Exposure value"
      description="Scene brightness at ISO 100"
      accent="teal"
      padding="compact"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <CalculatorStat
          label="EV"
          value={exposureValue.isValid ? `${exposureValue.ev}` : '—'}
          helperText={exposureValue.description || 'Enter valid settings'}
          tone="teal"
        />
        <CalculatorStat
          label="Settings"
          value={exposureValue.isValid ? formatAperture(values.aperture) : '—'}
          helperText={
            exposureValue.isValid
              ? `${formatShutterSpeed(values.shutterSpeed)} · ISO ${values.iso}`
              : ''
          }
        />
      </div>

      <div className="rounded-2xl p-4 font-mono text-sm border border-secondary bg-background/20 text-primary text-center">
        EV = log
        <sub>2</sub>(N<sup>2</sup> &times; 100 / t &times; S) ={' '}
        <span className="font-semibold">
          {exposureValue.isValid ? exposureValue.ev : '—'}
        </span>
      </div>
    </CalculatorCard>
  );
}

type PresetWarningDirection = PresetWarning['direction'];

// What to suggest doing instead, keyed by which value the preset couldn't
// reach within the standard dial range AND which way it missed: the fix
// for a preset that needs *more* range is never the same as the fix for
// one that needs *less* (e.g. a too-bright scene needing a smaller
// aperture than f/64 can't be fixed by opening the aperture further).
const PRESET_WARNING_HINTS = {
  shutterSpeed: {
    over: 'Use Bulb, or open the aperture / raise ISO.',
    under: 'Stop down or lower ISO, or use an ND filter.',
  },
  aperture: {
    over: 'Use a faster shutter speed or lower ISO, or an ND filter.',
    under: 'Use a slower shutter speed or raise ISO.',
  },
  iso: {
    over: 'Use a wider aperture or a slower shutter speed instead.',
    under: 'Use a narrower aperture or a faster shutter speed instead.',
  },
} satisfies Record<SolveFor, Record<PresetWarningDirection, string>>;

// How to phrase "the exact value is past the dial's limit" for each
// variable/direction pair so it reads naturally either way (a shutter
// speed is "longer" or "faster", an aperture is "smaller" or "wider", ISO
// is "above" or "below" — never the same word for opposite directions).
const PRESET_WARNING_RANGE_PHRASE = {
  shutterSpeed: {
    over: (limit: string) => `longer than the ${limit} limit`,
    under: (limit: string) => `faster than the ${limit} limit`,
  },
  aperture: {
    over: (limit: string) => `smaller than the ${limit} limit`,
    under: (limit: string) => `wider than the ${limit} limit`,
  },
  iso: {
    over: (limit: string) => `above the ${limit} limit`,
    under: (limit: string) => `below the ${limit} limit`,
  },
} satisfies Record<
  SolveFor,
  Record<PresetWarningDirection, (limit: string) => string>
>;

/**
 * Builds the inline notice text for a preset that landed outside the
 * standard dial range, e.g. "Night Sky (EV -2) needs 256" at f/8, ISO 100:
 * longer than the 30" limit. Use Bulb, or open the aperture / raise ISO."
 */
function formatPresetWarningMessage(
  warning: PresetWarning,
  values: CameraExposureFormState
): string {
  const preset = EV_PRESETS.find((p) => p.ev === warning.presetEv);
  const label = preset
    ? `${preset.label} (EV ${warning.presetEv})`
    : `EV ${warning.presetEv}`;

  const context =
    warning.variable === 'shutterSpeed'
      ? `${formatAperture(values.aperture)}, ISO ${values.iso}`
      : warning.variable === 'aperture'
        ? `${formatShutterSpeed(values.shutterSpeed)}, ISO ${values.iso}`
        : `${formatAperture(values.aperture)}, ${formatShutterSpeed(values.shutterSpeed)}`;

  const rangePhrase = PRESET_WARNING_RANGE_PHRASE[warning.variable][
    warning.direction
  ](warning.limit);
  const hint = PRESET_WARNING_HINTS[warning.variable][warning.direction];

  return `${label} needs ${warning.required} at ${context}: ${rangePhrase}. ${hint}`;
}

/**
 * Wraps the notice in a live region that stays mounted (with `aria-live`
 * always present) even when there's no warning, so screen readers announce
 * the *first* warning too — not just later swaps between two warnings.
 * `StatusAlert` sets its own `role` by default; `omitRole` avoids nesting a
 * second live region inside this wrapper's.
 *
 * `<output>` carries an implicit `role="status"` (per the ARIA spec, via
 * `aria-query`'s tag mapping) — using the semantic tag instead of
 * `<div role="status">` is also what satisfies `jsx-a11y/prefer-tag-over-role`.
 * `className="block"` keeps it from behaving as inline content, since
 * `<output>` is inline by default and `StatusAlert` renders a flex block.
 */
function PresetWarningNotice({
  presetWarning,
  values,
}: {
  presetWarning: PresetWarning | null;
  values: CameraExposureFormState;
}) {
  return (
    <output className="block" aria-live="polite">
      {presetWarning && (
        <StatusAlert
          action="warning"
          message={formatPresetWarningMessage(presetWarning, values)}
          omitRole
        />
      )}
    </output>
  );
}

function CameraExposureSidebar() {
  return (
    <CalculatorCard
      title="How this calculator works"
      padding="normal"
      className="bg-surface-muted/80"
    >
      <div className="space-y-6">
        <p
          className="text-[15px] leading-relaxed"
          style={{ color: 'var(--color-text-secondary)' }}
        >
          The exposure triangle links aperture, shutter speed, and ISO. Changing
          one requires adjusting another to maintain the same exposure. This
          calculator helps you find those relationships and compare different
          settings.
        </p>

        <div className="space-y-3">
          <h3
            className="text-sm font-semibold"
            style={{ color: 'var(--color-text-primary)' }}
          >
            How to use
          </h3>
          <ol className="ml-5 space-y-2 list-decimal">
            {HOW_TO_USE.map((item) => (
              <li
                key={item}
                className="pl-2 text-[15px] leading-relaxed"
                style={{ color: 'var(--color-text-secondary)' }}
              >
                {item}
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-3">
          <h3
            className="text-sm font-semibold"
            style={{ color: 'var(--color-text-primary)' }}
          >
            Tips
          </h3>
          <ul className="ml-5 space-y-2 list-disc">
            {TIPS.map((tip) => (
              <li
                key={tip}
                className="pl-2 text-[15px] leading-relaxed"
                style={{ color: 'var(--color-text-secondary)' }}
              >
                {tip}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </CalculatorCard>
  );
}

function EquivalentExposuresCard({
  equivalentExposures,
  exposureValue,
  iso,
}: {
  equivalentExposures: EquivalentExposure[];
  exposureValue: ExposureValueResult;
  iso: number;
}) {
  if (!exposureValue.isValid || equivalentExposures.length === 0) return null;
  return (
    <CalculatorCard
      title="Equivalent exposures"
      description={`Same EV ${exposureValue.ev} at ISO ${iso}`}
      accent="sky"
      padding="compact"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr
              className="border-b"
              style={{
                borderColor: 'var(--color-border-secondary)',
              }}
            >
              <th
                className="py-2 px-3 text-left font-medium"
                style={{ color: 'var(--color-on-accent-muted)' }}
              >
                Aperture
              </th>
              <th
                className="py-2 px-3 text-left font-medium"
                style={{ color: 'var(--color-on-accent-muted)' }}
              >
                Shutter Speed
              </th>
            </tr>
          </thead>
          <tbody>
            {equivalentExposures.map((eq) => (
              <tr
                key={eq.apertureLabel}
                className={`border-b ${eq.isCurrentSetting ? 'font-semibold' : ''}`}
                style={{
                  borderColor: 'var(--color-border-muted)',
                  backgroundColor: eq.isCurrentSetting
                    ? 'var(--color-surface-elevated)'
                    : undefined,
                  color: 'var(--color-on-accent)',
                }}
              >
                <td className="py-2 px-3">{eq.apertureLabel}</td>
                <td className="py-2 px-3">
                  {eq.shutterSpeedLabel}
                  {eq.isCurrentSetting && (
                    <span
                      className="ml-2 text-xs font-semibold"
                      style={{
                        color: 'var(--color-on-accent)',
                      }}
                    >
                      current
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p
        className="text-xs mt-2"
        style={{ color: 'var(--color-on-accent-muted)' }}
      >
        Shutter speeds rounded to the nearest dial setting
      </p>
    </CalculatorCard>
  );
}

function ExposureSettingsCard({
  values,
  set,
}: {
  values: CameraExposureFormState;
  set: UseCameraExposureCalculator['set'];
}) {
  const apertureKey = apertureToKey(values.aperture);
  const shutterKey = shutterSpeedToKey(values.shutterSpeed);
  const isoKey = isoToKey(values.iso);
  return (
    <CalculatorCard
      title="Exposure settings"
      description="Set aperture, shutter speed, and ISO."
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label="Aperture"
            selectedValue={apertureKey}
            onValueChange={(v) =>
              set('aperture', APERTURE_BY_OPTION.get(v) ?? values.aperture)
            }
            items={optionsWithCurrent(
              apertureOptions,
              APERTURE_BY_OPTION,
              apertureKey,
              values.aperture
            )}
            ariaLabel="Aperture"
          />
          <Select
            label="Shutter speed"
            selectedValue={shutterKey}
            onValueChange={(v) =>
              set(
                'shutterSpeed',
                SHUTTER_SPEED_BY_OPTION.get(v) ?? values.shutterSpeed
              )
            }
            items={optionsWithCurrent(
              shutterSpeedOptions,
              SHUTTER_SPEED_BY_OPTION,
              shutterKey,
              values.shutterSpeed
            )}
            ariaLabel="Shutter speed"
          />
          <Select
            label="ISO"
            selectedValue={isoKey}
            onValueChange={(v) =>
              set('iso', ISO_BY_OPTION.get(v) ?? values.iso)
            }
            items={optionsWithCurrent(
              isoOptions,
              ISO_BY_OPTION,
              isoKey,
              values.iso
            )}
            ariaLabel="ISO"
          />
        </div>
      </div>
    </CalculatorCard>
  );
}

function ExposureComparisonCard({
  values,
  set,
  comparison,
}: {
  values: CameraExposureFormState;
  set: UseCameraExposureCalculator['set'];
  comparison: ExposureComparison;
}) {
  return (
    <CalculatorCard
      title="Exposure comparison"
      description="Stops difference between exposure A (above) and exposure B"
      accent="violet"
      padding="compact"
    >
      {/* Comparison Inputs */}
      <div className="space-y-3">
        <h3
          className="text-xs font-semibold uppercase tracking-[0.25em]"
          style={{ color: 'var(--color-on-accent-soft)' }}
        >
          Exposure B
        </h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label="Aperture"
            selectedValue={apertureToKey(values.compareAperture)}
            onValueChange={(v) =>
              set(
                'compareAperture',
                APERTURE_BY_OPTION.get(v) ?? values.compareAperture
              )
            }
            items={apertureOptions}
            ariaLabel="Compare aperture"
          />
          <Select
            label="Shutter"
            selectedValue={shutterSpeedToKey(values.compareShutterSpeed)}
            onValueChange={(v) =>
              set(
                'compareShutterSpeed',
                SHUTTER_SPEED_BY_OPTION.get(v) ?? values.compareShutterSpeed
              )
            }
            items={shutterSpeedOptions}
            ariaLabel="Compare shutter speed"
          />
          <Select
            label="ISO"
            selectedValue={isoToKey(values.compareIso)}
            onValueChange={(v) =>
              set('compareIso', ISO_BY_OPTION.get(v) ?? values.compareIso)
            }
            items={isoOptions}
            ariaLabel="Compare ISO"
          />
        </div>
      </div>

      {comparison.isValid && (
        <div className="space-y-3 mt-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <CalculatorStat
              label="Stops difference"
              value={`${comparison.stopsDifference > 0 ? '+' : ''}${comparison.stopsDifference}`}
              helperText={
                comparison.stopsDifference > 0
                  ? 'A is darker than B'
                  : comparison.stopsDifference < 0
                    ? 'B is darker than A'
                    : 'Same exposure'
              }
              tone="default"
            />
            <div className="space-y-2">
              <ResultRow label="Exposure A" value={`EV ${comparison.evA}`} />
              <ResultRow label="Exposure B" value={`EV ${comparison.evB}`} />
            </div>
          </div>
        </div>
      )}
    </CalculatorCard>
  );
}

function EVPresetsCard({
  values,
  set,
  presetsOpen,
  onToggle,
  onPresetClick,
}: {
  values: CameraExposureFormState;
  set: UseCameraExposureCalculator['set'];
  presetsOpen: boolean;
  onToggle: () => void;
  onPresetClick: (ev: number) => void;
}) {
  return (
    <CalculatorCard
      title="EV presets"
      description="Select a lighting condition. The calculator adjusts the selected value to match."
      actions={
        <button
          type="button"
          onClick={onToggle}
          className="p-1.5 rounded-lg transition-colors"
          style={{ color: 'var(--color-text-muted)' }}
          aria-expanded={presetsOpen}
          aria-label={presetsOpen ? 'Collapse presets' : 'Expand presets'}
        >
          {presetsOpen ? (
            <ChevronUp className="size-4" />
          ) : (
            <ChevronDown className="size-4" />
          )}
        </button>
      }
    >
      {presetsOpen && (
        <div className="space-y-4">
          <Select
            label="When selecting a preset, adjust"
            selectedValue={values.solveFor}
            onValueChange={(v) =>
              set('solveFor', toSolveFor(v) ?? values.solveFor)
            }
            items={solveForOptions}
            ariaLabel="Value to solve for"
          />

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {EV_PRESETS.map((preset) => (
              <EVPresetButton
                key={preset.ev}
                ev={preset.ev}
                label={preset.label}
                description={preset.description}
                onClick={onPresetClick}
              />
            ))}
          </div>
        </div>
      )}
    </CalculatorCard>
  );
}

type UseCameraExposureCalculator = ReturnType<
  typeof useCameraExposureCalculator
>;

export default function CameraExposureCalculatorPage({
  linkSearch,
}: CalculatorLinkProps<typeof cameraExposureLink>) {
  const linkOverrides = cameraExposureLink.read(linkSearch ?? {});
  const [presetsOpen, setPresetsOpen] = useState(false);

  const {
    values,
    set,
    reset,
    applyPreset,
    presetWarning,
    exposureValue,
    equivalentExposures,
    comparison,
  } = useCameraExposureCalculator({ overrides: linkOverrides });
  const { share, manualCopyDialog } = useShareLink('exposure');

  useCalculatorAnalytics({
    tool: 'exposure',
    mode: values.solveFor === 'shutterSpeed' ? 'shutter' : values.solveFor,
  });

  // The EV itself is the preset identity, and it is one of our own constants
  // rather than anything the user supplied.
  const handlePresetClick = useCallback(
    (ev: number) => {
      trackEvent('preset_applied', { tool: 'exposure', preset: ev });
      applyPreset(ev);
    },
    [applyPreset]
  );

  const results = useMemo(
    () => (
      <div className="space-y-6">
        {/* EV Result — desktop right column only */}
        <div className="hidden md:block">
          <EVResultCard exposureValue={exposureValue} values={values} />
        </div>

        {/* Preset out-of-range notice — desktop right column only */}
        <div className="hidden md:block">
          <PresetWarningNotice presetWarning={presetWarning} values={values} />
        </div>

        {/* Equivalent Exposures — desktop right column only */}
        <div className="hidden md:block">
          <EquivalentExposuresCard
            equivalentExposures={equivalentExposures}
            exposureValue={exposureValue}
            iso={values.iso}
          />
        </div>

        {/* EV Presets — desktop right column only */}
        <div className="hidden md:block">
          <EVPresetsCard
            values={values}
            set={set}
            presetsOpen={presetsOpen}
            onToggle={() => setPresetsOpen((prev) => !prev)}
            onPresetClick={handlePresetClick}
          />
        </div>
      </div>
    ),
    [
      values,
      set,
      handlePresetClick,
      exposureValue,
      equivalentExposures,
      presetWarning,
      presetsOpen,
    ]
  );

  return (
    <>
      <ResultAnnouncer
        message={describeExposureResult(exposureValue, values, comparison)}
      />
      <CalculatorLayout
        title="Camera Exposure Calculator"
        icon={getRouteIcon('/exposure')}
        accentTone={getRouteAccent('/exposure')}
        onReset={reset}
        onShare={() => share(cameraExposureLink.build(values))}
        description={
          <>
            Balance aperture, shutter speed, and ISO for correct exposure.
            <br />
            Find equivalent exposures and compare settings across different
            lighting conditions.
          </>
        }
        sidebar={<CameraExposureSidebar />}
        results={results}
      >
        {/* Exposure Settings — always visible */}
        <ExposureSettingsCard values={values} set={set} />

        {/* EV Result — mobile only; on desktop this lives in the results column */}
        <div className="md:hidden">
          <EVResultCard exposureValue={exposureValue} values={values} />
        </div>

        {/* Preset out-of-range notice — mobile only; on desktop this lives in the results column */}
        <div className="md:hidden">
          <PresetWarningNotice presetWarning={presetWarning} values={values} />
        </div>

        {/* Equivalent Exposures — mobile only; on desktop this lives in the results column */}
        <div className="md:hidden">
          <EquivalentExposuresCard
            equivalentExposures={equivalentExposures}
            exposureValue={exposureValue}
            iso={values.iso}
          />
        </div>

        {/* Exposure Comparison — always visible */}
        <ExposureComparisonCard
          values={values}
          set={set}
          comparison={comparison}
        />

        {/* EV Presets — mobile only; on desktop this lives in the results column */}
        <div className="md:hidden">
          <EVPresetsCard
            values={values}
            set={set}
            presetsOpen={presetsOpen}
            onToggle={() => setPresetsOpen((prev) => !prev)}
            onPresetClick={handlePresetClick}
          />
        </div>
      </CalculatorLayout>
      {manualCopyDialog}
    </>
  );
}
