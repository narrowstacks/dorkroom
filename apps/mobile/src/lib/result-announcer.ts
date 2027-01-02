/**
 * When a calculator result is spoken by the screen reader. Pure timing logic
 * behind `hooks/use-announce-result.ts`, so it can be tested without React
 * Native. The phrases are in `announce-result.ts`.
 */

/** Quiet period before a changed result is spoken, so typing a number does not spam. */
export const ANNOUNCE_DEBOUNCE_MS = 700;

/**
 * Time after a screen mounts in which changes are restored state (persisted
 * inputs hydrate in an effect after the first render), not edits. Too short
 * for a person to have changed an input.
 */
export const ANNOUNCE_SETTLE_MS = 400;

/** Trims a candidate phrase; empty or missing text means "nothing to say". */
export function normalizeAnnouncement(
  text: string | null | undefined
): string | null {
  const trimmed = text?.trim();
  return trimmed ? trimmed : null;
}

export interface ResultReport {
  /** The phrase for the current result; null or empty while there is none. */
  text: string | null | undefined;
  /**
   * What has to change for the phrase to be spoken. Defaults to the phrase
   * itself. Give one when the phrase also moves for a reason that is already
   * announced elsewhere.
   */
  changeKey?: string;
  /** Whether the screen is the one being looked at. */
  focused: boolean;
}

export interface ResultAnnouncer {
  /** Call on mount; returns the cleanup for unmount. */
  start(): () => void;
  /** Report what the screen shows now. */
  report(next: ResultReport): void;
}

/**
 * - Speaks a result once it has sat still for `delayMs`, and only if it differs
 *   from the last settled one.
 * - Opening a screen is not a change: whatever is shown while it settles
 *   (restored inputs included) is the baseline. The timer starts on mount, so
 *   a slow first render cannot push hydration past it.
 * - No result (invalid inputs) cancels a pending phrase and says nothing. Once
 *   settled it is remembered, so a result that comes back is spoken again.
 * - A hidden screen (tabs stay mounted) is silent, and what it shows when it is
 *   seen again is the new baseline: a unit flipped in Settings is not replayed.
 */
export function createResultAnnouncer(
  speak: (phrase: string) => void,
  delayMs: number = ANNOUNCE_DEBOUNCE_MS,
  settleMs: number = ANNOUNCE_SETTLE_MS
): ResultAnnouncer {
  let ready = false;
  let wasFocused = false;
  let baseline: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    start() {
      ready = false;
      const settle = setTimeout(() => {
        ready = true;
      }, settleMs);
      return () => {
        clearTimeout(settle);
        clearTimeout(timer);
      };
    },
    report({ text, changeKey, focused }) {
      clearTimeout(timer);
      const phrase = normalizeAnnouncement(text);
      const key = phrase === null ? null : (changeKey ?? phrase);
      const returning = focused && !wasFocused;
      wasFocused = focused;
      if (!ready || !focused || returning) {
        baseline = key;
        return;
      }
      if (key === baseline) return;
      timer = setTimeout(() => {
        baseline = key;
        if (phrase !== null) speak(phrase);
      }, delayMs);
    },
  };
}
