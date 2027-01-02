import { describe, expect, it } from 'vitest';
import { toolListRowLabel } from './tool-list-row-label';

describe('toolListRowLabel', () => {
  it('says an external link opens in the browser', () => {
    expect(toolListRowLabel('GitHub', true)).toBe(
      'GitHub, opens in the browser'
    );
  });

  it('is only the label for an ordinary row', () => {
    expect(toolListRowLabel('Restore film log', false)).toBe(
      'Restore film log'
    );
  });
});
