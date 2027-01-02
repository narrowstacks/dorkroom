import {
  INCH_MARKS,
  matBorderToInput,
  type MatPreset,
  parseMatInput,
  stripMatSuffix,
  toFraction,
  toFractionInput,
} from '../constants/mat-calculator';
import {
  convertDisplayToInches,
  convertInchesToDisplay,
  convertInchesToInputValue,
  formatMeasurement,
  type MeasurementUnit,
} from './unit-conversion';

/**
 * Unit boundary for the mat calculator, shared by the website and the app.
 *
 * Form state, persistence and every calculation stay in **inches** (see
 * `useMatCalculator`); these helpers are the only place inches become
 * centimetres and back, so switching the global measurement preference never
 * rewrites stored values.
 */

/** Stepper / arrow-key increment: 1/16" imperial, 1mm metric. */
const STEP_INCHES = 1 / 16;
const STEP_CM = 0.1;

/** Metric fields accept a trailing "cm", like `50cm` or `50 cm`. */
const CM_MARK = ['cm'];

/**
 * The number in a field's text. Metric allows a trailing "cm" and rejects an
 * inch mark, which would otherwise be stripped and the number read as cm.
 */
const parseDisplay = (display: string, unit: MeasurementUnit): number => {
  if (unit === 'imperial') return parseMatInput(display);
  if (stripMatSuffix(display, INCH_MARKS) !== display.trim()) return NaN;
  return parseMatInput(stripMatSuffix(display, CM_MARK));
};

/** Drop the padding `toFixed` adds, so 20.40 reads as "20.4" and 40.64 as "40.64". */
function trimDecimals(value: number, decimals: number): string {
  return String(Number(value.toFixed(decimals)));
}

/**
 * Format one measurement (inches) for the results, diagram and cutter cards.
 * Imperial keeps the nearest-1/16 fraction with an inch mark; metric renders
 * millimetre-precision centimetres, matching the border calculator. Both return
 * an empty string for NaN or negative input, as `toFraction` always has.
 */
export function formatMatValue(inches: number, unit: MeasurementUnit): string {
  if (unit === 'imperial') {
    return toFraction(inches);
  }
  if (Number.isNaN(inches) || inches < 0) {
    return '';
  }
  return formatMeasurement(inches, unit);
}

/**
 * Format one measurement for the best-fit preview line. It previews what
 * `applyBestFit` will write, so it renders through the same `matBorderToInput`
 * (1/16" imperial, 1mm metric) and never falls back to the invalid-input
 * placeholder; metric then reads the result at the field's own precision, so
 * the preview and the field agree.
 */
export function formatMatPreview(
  inches: number,
  unit: MeasurementUnit
): string {
  const snapped = matBorderToInput(inches, unit);
  if (unit === 'imperial') {
    return `${snapped}″`;
  }
  return `${matValueToDisplay(snapped, unit)}cm`;
}

/**
 * Stored inch string to the text shown in a field. Imperial is a pass-through
 * so fraction entry ("2 3/4") round-trips verbatim.
 */
export function matValueToDisplay(
  value: string,
  unit: MeasurementUnit
): string {
  if (unit === 'imperial') {
    return value;
  }
  const inches = parseMatInput(value);
  if (Number.isNaN(inches)) {
    // A typo kept by matDisplayToValue shows as typed, not blanked.
    return value.trim();
  }
  // Shortest cm text that maps back to the same stored inches, shared with
  // every calculator's metric inputs, so neither unit drifts on re-commit.
  return String(convertInchesToInputValue(inches, unit));
}

/**
 * Field text back to the inch string kept in form state. Empty text commits
 * an empty string. Unparseable text is kept as typed, as imperial does: it
 * parses as NaN downstream, so a typo reads as invalid rather than as an
 * empty field (an empty reveal means "no reveal"). A trailing "cm" is allowed
 * in metric.
 */
export function matDisplayToValue(
  display: string,
  unit: MeasurementUnit
): string {
  if (unit === 'imperial') {
    return display;
  }
  const parsed = parseDisplay(display, unit);
  if (Number.isNaN(parsed)) {
    return display.trim();
  }
  return String(convertDisplayToInches(parsed, unit));
}

/**
 * Step the *displayed* value by one notch, snapped to that unit's grid and
 * clamped at zero: 1/16" in imperial, 1mm in metric.
 */
export function stepMatDisplay(
  display: string,
  unit: MeasurementUnit,
  direction: 1 | -1
): string {
  const step = unit === 'imperial' ? STEP_INCHES : STEP_CM;
  const current = parseDisplay(display, unit);
  const base = Number.isNaN(current) ? 0 : current;
  const snapped = Math.round(base / step) * step;
  const next = Math.max(0, snapped + direction * step);
  return unit === 'imperial' ? toFractionInput(next) : trimDecimals(next, 1);
}

/** Human-readable step size for the stepper buttons' accessible names. */
export function matStepLabel(unit: MeasurementUnit): string {
  return unit === 'imperial' ? '1/16 inch' : '1 mm';
}

/**
 * Label for a board-size preset chip. The presets are standard inch boards,
 * so imperial keeps the conventional name ("16×20"); metric shows the same
 * board converted, at the precision the results use ("40.6×50.8cm").
 */
export function formatMatPresetLabel(
  preset: MatPreset,
  unit: MeasurementUnit
): string {
  if (unit === 'imperial') {
    return preset.label;
  }
  const w = trimDecimals(convertInchesToDisplay(preset.w, unit), 1);
  const h = trimDecimals(convertInchesToDisplay(preset.h, unit), 1);
  return `${w}×${h}cm`;
}
