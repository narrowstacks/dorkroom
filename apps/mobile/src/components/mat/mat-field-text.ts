import {
  matDisplayToValue,
  matValueToDisplay,
  type MeasurementUnit,
} from '@dorkroom/logic';

/** What was typed into a mat field, and the inches it was stored as. */
export interface MatDraft {
  text: string;
  value: string;
  unit: MeasurementUnit;
}

/** Typed text as a draft; `value` is what to store. */
export const typeMatField = (
  text: string,
  unit: MeasurementUnit
): MatDraft => ({
  text,
  value: matDisplayToValue(text, unit),
  unit,
});

/**
 * The text a mat field shows: what was typed, as long as the stored value is
 * still the one it made (so "20." keeps its dot on the way to "20.5"), else
 * the stored inches in the field's unit (after a drag, a preset or a change of
 * unit).
 */
export function matFieldText(
  draft: MatDraft | null,
  value: string,
  unit: MeasurementUnit
): string {
  return draft !== null && draft.unit === unit && draft.value === value
    ? draft.text
    : matValueToDisplay(value, unit);
}
