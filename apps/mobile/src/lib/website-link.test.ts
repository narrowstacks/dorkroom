import { describe, expect, it } from 'vitest';
import { PHASES } from '@/lib/tools';
import { WEBSITE, websiteUrl } from './website-link';

describe('websiteUrl', () => {
  it('opens the same page on the website', () => {
    expect(websiteUrl('/films')).toBe('https://dorkroom.art/films');
    expect(websiteUrl('docs/guides')).toBe('https://dorkroom.art/docs/guides');
  });

  it('never leaves dorkroom.art', () => {
    expect(new URL(websiteUrl('//evil.example/x')).host).toBe('dorkroom.art');
  });

  it('opens the front page for a path only the app has', () => {
    for (const { id } of PHASES) {
      expect(websiteUrl(`/${id}/nothing`)).toBe(WEBSITE);
    }
    expect(websiteUrl('/film-log/roll/abc')).toBe(WEBSITE);
    expect(websiteUrl('/')).toBe(WEBSITE);
  });
});
