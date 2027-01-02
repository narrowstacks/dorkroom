import { cn } from '@dorkroom/ui';

/** The button look, for a link that reads as an action. */
export function actionClassName(variant: 'primary' | 'secondary'): string {
  return cn(
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]',
    'disabled:cursor-not-allowed disabled:opacity-40',
    variant === 'primary'
      ? 'bg-[color:var(--color-brand)] text-[color:var(--color-background)]'
      : 'border border-[color:var(--color-border-secondary)] text-[color:var(--color-text-primary)] hover:bg-[rgba(var(--color-background-rgb),0.08)]'
  );
}
