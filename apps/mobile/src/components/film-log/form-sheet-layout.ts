// Pure height maths for a form inside a `BottomSheet` whose body scrolls
// (the camera and lens forms, #733). Tested in `form-sheet-layout.test.ts`.

import {
  sheetBottomPadding,
  sheetHeaderHeight,
  sheetMaxHeight,
} from '@/components/bottom-sheet-layout';

/** The body never takes more than this share of the window, so the page
 * behind stays in view. */
export const MAX_BODY_SHARE = 0.6;
/** The body never gets shorter than this, so a field and a half show. */
export const MIN_BODY_HEIGHT = 120;

/** From this text size the camera form's "Interchangeable lenses" / "Fixed
 * lens" choice stacks its two segments, which no longer fit side by side. */
export const LENS_KIND_STACK_FONT_SCALE = 1.3;

export function stacksLensKind(fontScale: number): boolean {
  return fontScale >= LENS_KIND_STACK_FONT_SCALE;
}

/**
 * How tall the scrolling body is with the keyboard at a given height: the
 * sheet's own maximum less its header, the pinned footer (the commit) and its
 * bottom padding, capped at 60% of the window. The layout itself comes from the
 * sheet; this says how much room a focused field has to be scrolled into.
 */
export function formBodyMaxHeight(input: {
  windowHeight: number;
  keyboardHeight: number;
  topInset: number;
  bottomInset: number;
  footerHeight: number;
  fontScale: number;
}): number {
  const free =
    sheetMaxHeight(input) -
    sheetHeaderHeight(input.fontScale) -
    input.footerHeight -
    sheetBottomPadding(input.bottomInset, input.keyboardHeight);
  return Math.max(
    MIN_BODY_HEIGHT,
    Math.min(input.windowHeight * MAX_BODY_SHARE, free)
  );
}
