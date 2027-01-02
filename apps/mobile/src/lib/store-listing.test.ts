import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Every block to paste into a store: "```text <id> <limit>" in the listing. */
const listing = readFileSync(
  join(__dirname, '..', '..', 'docs', 'store-listing.md'),
  'utf8'
);
const blocks = [
  ...listing.matchAll(/```text (\S+) (\d+)\n([\s\S]*?)\n```/g),
].map(([, id, limit, text]) => ({ id, limit: Number(limit), text }));

describe('store listing text', () => {
  it('has every field both stores ask for', () => {
    expect(blocks.map(({ id }) => id)).toEqual([
      'app-store-name',
      'app-store-subtitle',
      'app-store-promotional',
      'app-store-keywords',
      'app-store-description',
      'app-store-review-notes',
      'play-name',
      'play-short',
      'play-description',
      'play-exact-alarm',
      'play-location',
    ]);
  });

  it.each(blocks)('$id fits in $limit characters', ({ text, limit }) => {
    expect(text.length).toBeLessThanOrEqual(limit);
  });

  it('names nothing of Apple’s in Play text', () => {
    for (const { id, text } of blocks.filter((b) => b.id.startsWith('play-'))) {
      expect(text, id).not.toMatch(
        /iPhone|iPad|iOS|Apple|App Store|Dynamic Island|Control Center|Spotlight|Siri|Live Activit|\bPhotos\b/
      );
    }
  });

  it('names no other store or system in App Store text', () => {
    for (const { id, text } of blocks.filter((b) =>
      b.id.startsWith('app-store-')
    )) {
      expect(text, id).not.toMatch(/Android|Google|Play Store|Quick Settings/);
    }
  });

  it('opens the Play description with the timer the exact alarms are for', () => {
    const play = blocks.find(({ id }) => id === 'play-description');
    expect(play?.text.split('\n\n')[1]).toMatch(/^Process timer:/);
  });
});
