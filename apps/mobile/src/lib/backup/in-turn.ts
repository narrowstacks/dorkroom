// Long work done one piece after another, never at once: a backup holds one
// chunk of one photo in memory however many photos there are.

/** Runs `step` until it returns false, with `pause` between two runs so the app
 * can draw and take a tap. */
export async function repeat(
  step: () => boolean,
  pause?: () => Promise<void>
): Promise<void> {
  if (!step()) return;
  await pause?.();
  return repeat(step, pause);
}

/** Runs `work` on each item, starting the next when the last has finished. A
 * failure stops the rest. */
export async function inTurn<T>(
  items: Iterator<T>,
  work: (item: T) => Promise<void>
): Promise<void> {
  const next = items.next();
  if (next.done) return;
  await work(next.value);
  return inTurn(items, work);
}
