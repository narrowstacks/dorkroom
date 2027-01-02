// Counts live text size changes, so `ScalingText` can tell React to measure
// again. Why that is needed is in `src/components/scaling-text.tsx`.

/** Long enough for the native side to have laid out at the new size. */
export const SETTLE_MS = 400;

interface FontScaleSource {
  current: () => number;
  /** Calls back after any window change; returns the unsubscribe. */
  onChange: (listener: () => void) => () => void;
}

/**
 * A revision that goes up when the font scale changes and once more after it
 * has settled. React's first render at the new size can land before the native
 * layout does and then be the stale one; the second cannot.
 */
export function createTextScaleRevision(source: FontScaleSource) {
  let revision = 0;
  let scale = source.current();
  let settle: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;
  const listeners = new Set<() => void>();

  const bump = () => {
    revision += 1;
    for (const listener of listeners) listener();
  };
  const check = () => {
    const next = source.current();
    if (next === scale) return;
    scale = next;
    bump();
    clearTimeout(settle);
    settle = setTimeout(bump, SETTLE_MS);
  };

  return {
    get: () => revision,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      stop ??= source.onChange(check);
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        stop?.();
        stop = undefined;
      };
    },
  };
}

/**
 * `minimumFontScale` nudged by the revision: a change too small to see, which
 * still makes it a new prop. Untouched until the text size first changes.
 */
export function revisedMinimumFontScale(
  minimumFontScale: number | undefined,
  revision: number
): number | undefined {
  if (revision === 0) return minimumFontScale;
  return (minimumFontScale ?? 0.01) + (revision % 100) * 0.0001;
}
