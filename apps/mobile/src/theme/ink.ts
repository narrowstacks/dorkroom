import { SAFELIGHT_TOKENS } from '@/theme/safelight-tokens';

/**
 * Ink levels as colour values, for what a class can't carry: a placeholder, an
 * icon tint, a style object. Pass them through `useDimInk`, which swaps in the
 * safelight red. Never write a grey by hand: these follow the tokens, whose
 * contrast is tested.
 */
export const INK = {
  /** Placeholders and hints: `text-ink-40`. */
  hint: SAFELIGHT_TOKENS['--sl-ink-40'].normal,
  /** Secondary glyphs beside text: `text-ink-60`. */
  icon: SAFELIGHT_TOKENS['--sl-ink-60'].normal,
  /** Chevrons: `text-ink-30`, 3:1 and never text. */
  chevron: SAFELIGHT_TOKENS['--sl-ink-30'].normal,
} as const;
