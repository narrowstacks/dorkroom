// When a segmented control's labels no longer fit side by side. Pure, tested in
// `segmented-control-layout.test.ts`.

/** What surrounds the control: the screen's and the card's side padding, and
 * the control's own. */
const SIDE_SPACE = 72;
/** A segment label's default size, and the width of an average letter in it. */
const LETTER_WIDTH = 7.5;

/**
 * Whether the segments go in a column. iOS breaks inside a word that is wider
 * than its segment ("Imperia / l"), so they do once the longest word would not
 * fit. Never at the default text size or below: the labels are written to fit.
 */
export function stacksSegments(
  labels: readonly string[],
  windowWidth: number,
  fontScale: number
): boolean {
  if (fontScale <= 1 || labels.length === 0) return false;
  const longestWord = Math.max(
    ...labels.flatMap((label) => label.split(' ')).map((word) => word.length)
  );
  const segment = (windowWidth - SIDE_SPACE) / labels.length;
  return longestWord * LETTER_WIDTH * fontScale > segment;
}
