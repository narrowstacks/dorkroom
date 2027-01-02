import { describe, expect, it } from 'vitest';
import { PHONE_RESULTS_HEIGHT } from '../films-phone-layout';
import { wideResultsHeight } from '../wide-results-height';

describe('films results heights', () => {
  // Inline `dvh` is ignored on Kindle, so the list would render every row.
  it.each([
    ['phone', PHONE_RESULTS_HEIGHT],
    ['tablet', wideResultsHeight(false)],
    ['desktop', wideResultsHeight(true)],
  ])('%s reads the viewport height the stylesheet can lower', (_, height) => {
    expect(height).toContain('var(--viewport-height)');
    expect(height).not.toContain('dvh');
  });
});
