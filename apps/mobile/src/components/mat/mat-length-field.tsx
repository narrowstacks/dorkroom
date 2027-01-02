import { getDisplayUnitLabel, type MeasurementUnit } from '@dorkroom/logic';
import { useState } from 'react';
import { LabeledTextField } from '@/components/labeled-text-field';
import { type MatDraft, matFieldText, typeMatField } from './mat-field-text';

interface MatLengthFieldProps {
  /** The field's name without its unit, which is added. */
  label: string;
  /** The stored text, always inches. */
  value: string;
  /** Receives inches. */
  onChange: (value: string) => void;
  unit: MeasurementUnit;
}

/** A mat measurement, shown and typed in the unit from Settings. */
export function MatLengthField({
  label,
  value,
  onChange,
  unit,
}: MatLengthFieldProps) {
  const [draft, setDraft] = useState<MatDraft | null>(null);
  return (
    <LabeledTextField
      label={`${label} (${getDisplayUnitLabel(unit)})`}
      value={matFieldText(draft, value, unit)}
      onChangeText={(text) => {
        const next = typeMatField(text, unit);
        setDraft(next);
        onChange(next.value);
      }}
      keyboardType="numbers-and-punctuation"
    />
  );
}
