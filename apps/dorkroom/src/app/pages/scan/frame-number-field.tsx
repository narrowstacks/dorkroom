import { NumberInput } from '@dorkroom/ui';
import { useId, useState } from 'react';
import { MAX_FRAME } from './roll-session';

interface FrameNumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
}

/** A frame number. Half-typed text is kept here until it is one. */
export function FrameNumberField({
  label,
  value,
  onChange,
}: FrameNumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const change = (text: string) => {
    setDraft(text);
    if (/^\d{1,3}$/.test(text)) onChange(Number(text));
  };
  return (
    <div className="flex items-center gap-3">
      <label
        htmlFor={id}
        className="text-sm font-medium"
        style={{ color: 'var(--color-text-secondary)' }}
      >
        {label}
      </label>
      <NumberInput
        id={id}
        inputTitle={label}
        value={draft ?? String(value)}
        min={0}
        max={MAX_FRAME}
        onChangeText={change}
        onBlur={() => setDraft(null)}
        className="min-h-11"
      />
    </div>
  );
}
