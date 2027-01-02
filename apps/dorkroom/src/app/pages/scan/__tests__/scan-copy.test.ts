import { describe, expect, it } from 'vitest';
import { describeDust } from '../scan-copy';

describe('describeDust', () => {
  it('tells a very dusty film from one that blocks infrared', () => {
    const dusty = describeDust({
      repaired: 0,
      skipped: false,
      problem: 'too-dusty',
    });
    expect(dusty).toMatch(/Dust was not removed.*Clean the film/);
    expect(dusty).not.toMatch(/infrared/);
    expect(describeDust({ repaired: 0, skipped: true })).toMatch(
      /This film blocks infrared/
    );
  });
});
