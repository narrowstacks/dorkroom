import { describe, expect, it } from 'vitest';
import { freshIds } from './fresh-ids';

describe('freshIds', () => {
  it('leaves distinct and missing ids alone', () => {
    expect(freshIds(['a', 'b'])).toEqual([]);
    expect(freshIds([undefined, 'a', undefined])).toEqual([]);
  });

  it('renames every repeat to an id that is not in the list', () => {
    expect(freshIds(['a', 'a', 'a-2', 'a', 'b'])).toEqual([
      [1, 'a-3'],
      [3, 'a-4'],
    ]);
  });
});
