import type { Film } from '@dorkroom/api';
import { describe, expect, it, vi } from 'vitest';
import {
  buildFilmSlugIndex,
  getAllSlugsForFilm,
  getBaseFilm,
} from '../film-alias-resolver';

function makeFilm(overrides: Partial<Film> = {}): Film {
  return {
    id: 1,
    uuid: 'test-uuid',
    slug: 'kodak-tri-x-400',
    brand: 'Kodak',
    name: 'Tri-X 400',
    colorType: 'bw',
    isoSpeed: 400,
    grainStructure: null,
    description: '',
    manufacturerNotes: null,
    reciprocityFailure: null,
    discontinued: false,
    staticImageUrl: null,
    imageCredit: null,
    imageSourceUrl: null,
    aliases: [],
    baseFilmSlug: null,
    dateAdded: '2024-01-01',
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

// As the live data has them: ColorPlus 200 is a film of its own, and its slug is
// also an alias of Kodacolor 200 (#779).
const colorPlus = makeFilm({ id: 67, slug: 'kodak-colorplus-200' });
const kodacolor = makeFilm({
  id: 174,
  slug: 'kodak-kodacolor-200',
  aliases: [{ slug: 'kodak-colorplus-200', name: 'Kodak ColorPlus 200' }],
});

const ORDERS: [string, (films: Film[]) => Film[]][] = [
  ['listed in order', (films) => films],
  ['listed in reverse', (films) => films.toReversed()],
];

describe('film-alias-resolver', () => {
  describe('buildFilmSlugIndex', () => {
    it('indexes films by canonical slug', () => {
      const film = makeFilm();
      const index = buildFilmSlugIndex([film]);

      expect(index.size).toBe(1);
      expect(index.get('kodak-tri-x-400')).toBe(film);
    });

    it('indexes films by aliases', () => {
      const film = makeFilm({
        slug: 'kodak-tmax-400',
        aliases: [
          { slug: 'kodak-t-max-400', name: 'Kodak T-MAX 400' },
          { slug: 'kodak-tmx-400', name: 'Kodak TMX 400' },
        ],
      });
      const index = buildFilmSlugIndex([film]);

      expect(index.get('kodak-tmax-400')).toBe(film);
      expect(index.get('kodak-t-max-400')).toBe(film);
      expect(index.get('kodak-tmx-400')).toBe(film);
    });

    it.each(ORDERS)(
      'never gives an own slug to an alias, %s',
      (_name, order) => {
        const index = buildFilmSlugIndex(order([colorPlus, kodacolor]));

        expect(index.get('kodak-colorplus-200')).toBe(colorPlus);
        expect(index.get('kodak-kodacolor-200')).toBe(kodacolor);
      }
    );

    it.each(ORDERS)(
      'gives an alias two films claim to the first slug, %s',
      (_name, order) => {
        const shared = [{ slug: 'shared-alias', name: 'Shared Alias' }];
        const filmA = makeFilm({ slug: 'film-a', aliases: shared });
        const filmB = makeFilm({ slug: 'film-b', aliases: shared });
        const index = buildFilmSlugIndex(order([filmA, filmB]));

        expect(index.get('shared-alias')).toBe(filmA);
      }
    );

    it('warns once per conflict, and not when a film repeats its own alias', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const alias = { slug: 'lomo-400', name: 'Lomo 400' };
        buildFilmSlugIndex([makeFilm({ aliases: [alias, alias] })]);
        expect(warn).not.toHaveBeenCalled();

        buildFilmSlugIndex([colorPlus, kodacolor]);
        expect(warn).toHaveBeenCalledOnce();
        expect(warn.mock.calls[0][0]).toContain('kodak-colorplus-200');
      } finally {
        warn.mockRestore();
      }
    });

    it('handles empty film list', () => {
      const index = buildFilmSlugIndex([]);
      expect(index.size).toBe(0);
    });
  });

  describe('getBaseFilm', () => {
    it('returns base film when baseFilmSlug is set', () => {
      const base = makeFilm({ slug: 'kodak-tri-x-400', uuid: 'base-uuid' });
      const rebrand = makeFilm({
        slug: 'arista-premium-400',
        uuid: 'rebrand-uuid',
        baseFilmSlug: 'kodak-tri-x-400',
      });
      const index = buildFilmSlugIndex([base, rebrand]);

      expect(getBaseFilm(rebrand, index)).toBe(base);
    });

    it('returns undefined when no baseFilmSlug', () => {
      const film = makeFilm({ baseFilmSlug: null });
      const index = buildFilmSlugIndex([film]);

      expect(getBaseFilm(film, index)).toBeUndefined();
    });

    it('returns undefined when base film slug not found in index', () => {
      const rebrand = makeFilm({
        slug: 'arista-premium-400',
        baseFilmSlug: 'nonexistent-base',
      });
      const index = buildFilmSlugIndex([rebrand]);

      expect(getBaseFilm(rebrand, index)).toBeUndefined();
    });
  });

  describe('getAllSlugsForFilm', () => {
    it('returns only canonical slug when no aliases', () => {
      const film = makeFilm({ slug: 'kodak-tri-x-400', aliases: [] });

      expect(getAllSlugsForFilm(film, buildFilmSlugIndex([film]))).toEqual([
        'kodak-tri-x-400',
      ]);
    });

    it('returns canonical slug and all aliases', () => {
      const film = makeFilm({
        slug: 'kodak-tmax-400',
        aliases: [
          { slug: 'kodak-t-max-400', name: 'Kodak T-MAX 400' },
          { slug: 'kodak-tmx-400', name: 'Kodak TMX 400' },
        ],
      });

      expect(getAllSlugsForFilm(film, buildFilmSlugIndex([film]))).toEqual([
        'kodak-tmax-400',
        'kodak-t-max-400',
        'kodak-tmx-400',
      ]);
    });

    it("leaves out an alias that is another film's own slug", () => {
      const index = buildFilmSlugIndex([colorPlus, kodacolor]);

      expect(getAllSlugsForFilm(kodacolor, index)).toEqual([
        'kodak-kodacolor-200',
      ]);
      expect(getAllSlugsForFilm(colorPlus, index)).toEqual([
        'kodak-colorplus-200',
      ]);
    });
  });
});
