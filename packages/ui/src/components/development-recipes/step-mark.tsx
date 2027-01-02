import { Check } from 'lucide-react';
import type { FC } from 'react';
import { cn } from '../../lib/cn';

export interface StepMarkProps {
  step: number;
  /** `needed` is the one to do next. */
  state: 'needed' | 'waiting' | 'done';
  className?: string;
}

/**
 * Where a picker stands on the way to a recipe: a filled circle is next, an
 * outlined number waits and a check is done. Fill and shape carry it, because
 * darkroom and high contrast have one colour. Decorative: the page says which
 * picker is next in its own live region or button text.
 */
export const StepMark: FC<StepMarkProps> = ({ step, state, className }) => (
  <span
    aria-hidden="true"
    data-step-state={state}
    className={cn(
      'inline-flex size-7 shrink-0 items-center justify-center rounded-full border-1 text-sm font-semibold tabular-nums transition-colors',
      state === 'needed'
        ? 'border-[color:var(--color-brand)] bg-[color:var(--color-brand)] text-[color:var(--color-background)]'
        : 'border-primary text-secondary',
      className
    )}
  >
    {state === 'done' ? <Check className="size-4" /> : step}
  </span>
);
