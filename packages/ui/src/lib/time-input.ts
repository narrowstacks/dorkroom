import { formatClock } from '@dorkroom/logic';

/**
 * Minutes from what someone typed: "7:30", "7.5" or "7". Null when it is not a
 * time, which includes seconds past 59.
 */
export function parseTimeInput(input: string): number | null {
  const text = input.trim();
  const clock = /^(\d+):([0-5]\d)$/.exec(text);
  if (clock) return Number(clock[1]) + Number(clock[2]) / 60;
  return /^(\d+(\.\d*)?|\.\d+)$/.test(text) ? Number(text) : null;
}

/** Minutes as the field first shows them: "7:30", or "7" for a whole number. */
export function timeInputText(minutes: number): string {
  if (!minutes) return '';
  return Number.isInteger(minutes) ? String(minutes) : formatClock(minutes);
}
