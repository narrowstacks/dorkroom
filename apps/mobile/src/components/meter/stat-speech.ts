/** The snap error to one decimal, or null when the dial value is exact. */
export function roundedStopError(stops: number): number | null {
  const rounded = Math.round(stops * 10) / 10;
  return Math.abs(rounded) < 0.05 ? null : rounded;
}

/** What VoiceOver reads for one Meter setting: the value, who chose it, and how
 * far the dial value is from the reading, which sighted users get from the
 * colour, the lock and the small signed number. */
export function spokenStat(stat: {
  displayLabel: string;
  calculated: boolean;
  disabled?: boolean;
  stopError?: number;
}): string {
  if (stat.displayLabel === '—') return 'No reading';
  const parts = [stat.displayLabel.replace('ƒ/', 'f/')];
  if (stat.disabled) parts.push("locked to the roll's EI");
  if (stat.calculated) parts.push('calculated');
  const error =
    stat.stopError === undefined ? null : roundedStopError(stat.stopError);
  if (error !== null) {
    parts.push(
      `${Math.abs(error).toFixed(1)} stops ${error > 0 ? 'over' : 'under'}`
    );
  }
  return parts.join(', ');
}
