/**
 * One height for the list and the page beside it, fitting the viewport under
 * the toolbar: one line on desktop, two on tablet. Not `100dvh`, which Kindle
 * ignores in an inline style (see base.css).
 */
export const wideResultsHeight = (isDesktop: boolean) =>
  isDesktop
    ? 'calc(var(--viewport-height) - 336px)'
    : 'calc(var(--viewport-height) - 380px)';
