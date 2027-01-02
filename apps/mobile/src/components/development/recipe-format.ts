import type { Combination, Developer } from '@dorkroom/api';
import {
  formatTemperature,
  getKnownCombinationDilution,
  officialTagMaker,
} from '@dorkroom/logic';

/** Temperature unit shown in recipe UI (mobile-local preference). */
export type TempUnit = 'C' | 'F';

/**
 * Format a development time (in minutes) as the compact `Xm YYs` string used by
 * the web recipes table — e.g. 8.5 -> "8m 30s", 0.75 -> "45s", 5 -> "5m".
 * Returns "—" for non-finite or negative input.
 */
export function formatRecipeTime(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return '—';
  const totalSeconds = Math.round(minutes * 60);
  if (totalSeconds === 0) return '0s';
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

/** Shown and spoken where `resolveDilution` is null, in the web's words. */
export const UNKNOWN_DILUTION = 'Dilution not known';

/**
 * Resolve the dilution string for a recipe, following the web priority:
 * explicit `customDilution` -> the developer's named dilution looked up by
 * `dilutionId` -> "Stock" when the recipe names no dilution. Null when it names
 * one its developer does not list: that must never read, or be mixed, as Stock.
 */
export function resolveDilution(
  combination: Pick<Combination, 'customDilution' | 'dilutionId'>,
  developer?: Pick<Developer, 'dilutions'>
): string | null {
  return getKnownCombinationDilution(combination, developer);
}

/** The dilution in words for VoiceOver and TalkBack, which can read "1:50" as a
 * time and skip the sign in "1+1": "1 to 50", "1 plus 1". */
export function spokenDilution(dilution: string | null): string {
  if (dilution === null) return UNKNOWN_DILUTION.toLowerCase();
  return dilution
    .replace(/(\d)\s*:\s*(?=\d)/g, '$1 to ')
    .replace(/(\d)\s*\+\s*(?=\d)/g, '$1 plus ');
}

/** What the mixer measures out. A powder developer is mixed to stock first, so
 * its ratio counts parts of stock; anything else is poured as concentrate. */
export function developerPartOf(
  developer?: Pick<Developer, 'type'>
): 'concentrate' | 'stock' {
  return /powder/i.test(developer?.type ?? '') ? 'stock' : 'concentrate';
}

export interface PushPullDisplay {
  /** Signed magnitude label, e.g. "+1", "-2", "+0.5". */
  label: string;
  direction: 'push' | 'pull';
}

/**
 * Describe a push/pull value in stops for the badge. Box speed (0, or values
 * that round to 0) returns null so the caller renders nothing.
 */
export function pushPullDisplay(stops: number): PushPullDisplay | null {
  if (!Number.isFinite(stops)) return null;
  // Round to 1 decimal; treat anything that rounds to 0 as box speed.
  const rounded = Math.round(stops * 10) / 10;
  if (rounded === 0) return null;
  const sign = rounded > 0 ? '+' : '-';
  return {
    label: `${sign}${Math.abs(rounded)}`,
    direction: rounded > 0 ? 'push' : 'pull',
  };
}

/**
 * Format a recipe temperature in the selected unit, e.g. (20, 68, 'C') -> "20°C".
 * Whole numbers render without decimals; fractional values keep one decimal
 * (the shared 0.1° rule from @dorkroom/logic).
 */
export function formatRecipeTemp(
  temperatureC: number,
  temperatureF: number,
  unit: TempUnit
): string {
  return unit === 'C'
    ? formatTemperature(temperatureC, 'celsius', { trimTrailingZero: true })
    : formatTemperature(temperatureF, 'fahrenheit', { trimTrailingZero: true });
}

/** Brand accent hexes for official-source tags — mirrors the web dark
 * theme (apps/dorkroom/src/styles/theme.css [data-theme="dark"]). */
export const OFFICIAL_TAG_COLORS = new Map([
  ['official-ilford', '#6ef3a4'],
  ['official-kodak', '#e5ff7d'],
  ['official-fuji', '#7dd6ff'],
  ['official-cinestill', '#f87171'],
  ['official-rollei', '#c4b5fd'],
  ['official-lomography', '#f9a8d4'],
  ['official-jch', '#5eead4'],
]);
export const DEFAULT_TAG_COLOR = '#a1a1aa';
/** How strongly a pill is filled with its own colour: as much as leaves every
 * label above at 4.5:1 on it. */
export const TAG_FILL_ALPHA = 0.1;

export function officialTagColor(tag: string): string {
  return OFFICIAL_TAG_COLORS.get(tag.toLowerCase()) ?? DEFAULT_TAG_COLOR;
}

/** "official-cinestill" -> "Official CineStill Recipe", with the maker's name
 * as they write it; other tags pass through unchanged. */
export function officialTagLabel(tag: string): string {
  const maker = officialTagMaker(tag.toLowerCase());
  return maker === null ? tag : `Official ${maker} Recipe`;
}

/** "+1" -> "+1 stop", "-2" -> "-2 stops", "+0.5" -> "+0.5 stop". */
export function stopsText(label: string): string {
  return `${label} ${Math.abs(Number(label)) <= 1 ? 'stop' : 'stops'}`;
}

/**
 * Display value for the Agitation row: the API's agitation_method when
 * present ("intermittent" -> "Intermittent"), else "Standard".
 */
export function formatAgitationMethod(
  method: string | null | undefined
): string {
  const trimmed = method?.trim();
  if (!trimmed) return 'Standard';
  return trimmed[0].toUpperCase() + trimmed.slice(1);
}
