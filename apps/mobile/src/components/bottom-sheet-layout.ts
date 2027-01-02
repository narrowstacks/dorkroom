// Pure sizes of `BottomSheet`, shared with forms that scroll inside it
// (`film-log/form-sheet-layout.ts`). Tested in `bottom-sheet-layout.test.ts`.
import { CHROME_MAX_FONT_SCALE } from '@/theme/tokens';
import { TOUCH_TARGET } from '@/theme/touch-target';

/** The sheet's title and dismiss action stop growing with Dynamic Type at the
 * app's chrome cap, like the detent sheet's header and a navigation bar. */
export const SHEET_TITLE_MAX_FONT_SCALE = CHROME_MAX_FONT_SCALE;

/** Room kept above the sheet so its title never goes under the status bar. */
export const SHEET_TOP_GAP = 24;

/** Room under the sheet's content, above the home indicator or keyboard. */
const SHEET_BOTTOM_PAD = 16;

/** The title's font size; it has no fixed line height, so a line is about
 * 1.2 times this (the system font's natural line height). */
const TITLE_FONT_SIZE = 18;
const NATURAL_LINE_HEIGHT = 1.2;
/** The dismiss button's minimum height (`min-h-touch`), which sets the row's. */
const ROW_MIN_HEIGHT = TOUCH_TARGET;

/** The header's height at a text size: the panel's 16pt top padding, the title
 * row (at least the dismiss button, or the capped title line if taller)
 * and the 16pt gap under it. */
export function sheetHeaderHeight(fontScale: number): number {
  const scale = Math.min(Math.max(fontScale, 1), SHEET_TITLE_MAX_FONT_SCALE);
  const titleLine = TITLE_FONT_SIZE * NATURAL_LINE_HEIGHT * scale;
  return 16 + Math.max(ROW_MIN_HEIGHT, titleLine) + 16;
}

/** The tallest the sheet may be: what the keyboard and the status bar leave. A
 * list or scroll view directly inside it shrinks to fit. */
export function sheetMaxHeight(input: {
  windowHeight: number;
  topInset: number;
  keyboardHeight: number;
}): number {
  'worklet';
  return (
    input.windowHeight - input.topInset - SHEET_TOP_GAP - input.keyboardHeight
  );
}

/** The sheet's bottom padding. The keyboard covers the home indicator, so its
 * inset is not added on top of it. */
export function sheetBottomPadding(
  bottomInset: number,
  keyboardHeight: number
): number {
  'worklet';
  return Math.max(bottomInset - keyboardHeight, 0) + SHEET_BOTTOM_PAD;
}
