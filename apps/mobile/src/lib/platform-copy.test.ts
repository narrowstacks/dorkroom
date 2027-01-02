import { describe, expect, it } from 'vitest';
import * as ios from './platform-copy';
import * as android from './platform-copy.android';

describe('platform copy', () => {
  it('has the same lines on both systems', () => {
    expect(Object.keys(android).sort()).toEqual(Object.keys(ios).sort());
  });

  it.each(Object.entries(android))(
    'names nothing of Apple’s on Android: %s',
    (_name, text) => {
      expect(text).not.toMatch(
        /iPhone|iPad|Apple|iOS|\bPhotos\b|silent switch|Location Services|Privacy & Security/
      );
    }
  );

  it('keeps the safelight caveats on both', () => {
    for (const footer of [ios.SAFELIGHT_FOOTER, android.SAFELIGHT_FOOTER]) {
      expect(footer).toContain('Not tested as safe for photographic paper.');
      expect(footer).toContain(
        'Red light is not safe for film or color paper.'
      );
    }
  });
});
