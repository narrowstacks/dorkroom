import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONTAINER_HEIGHT,
  MAX_CONTAINER_HEIGHT,
} from '../../lib/virtualization';

describe('list container heights', () => {
  // Inline `dvh` is ignored on Kindle, so the list would render every row.
  it.each([DEFAULT_CONTAINER_HEIGHT, MAX_CONTAINER_HEIGHT])(
    '%s reads the viewport height the stylesheet can lower',
    (height) => {
      expect(height).toContain('var(--viewport-height)');
      expect(height).not.toContain('dvh');
    }
  );
});
