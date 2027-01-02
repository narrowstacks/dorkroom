import type { Combination, Film } from '@dorkroom/api';
import { describe, expect, it } from 'vitest';
import {
  type HomeResultGroup,
  searchHome,
  suggestHome,
} from '../../utils/home-search';
import { developer, film, FIXTURE_RECIPES } from './home-search.fixture';

/* A small made-up catalog: the times only tell one row from another. */

const bw = (
  slug: string,
  brand: string,
  name: string,
  iso: number,
  baseFilmSlug: string | null = null,
  aliases: Film['aliases'] = []
): Film => ({
  ...film(slug, brand, name, 'bw', iso, null, false, aliases),
  baseFilmSlug,
});

const row = (
  uuid: string,
  filmSlug: string,
  developerSlug: string,
  shootingIso: number,
  timeMinutes: number,
  dilutionId = '1'
): Combination => ({
  ...FIXTURE_RECIPES[0],
  uuid,
  filmSlug,
  filmStockId: filmSlug,
  developerSlug,
  developerId: developerSlug,
  shootingIso,
  dilutionId,
  customDilution: null,
  temperatureC: 20,
  temperatureF: 68,
  timeMinutes,
});

const MIXES: [string, string][] = [
  ['1', 'Stock'],
  ['2', '1+1'],
];

const DATA = {
  films: [
    bw('fomapan-100', 'Foma', 'Fomapan 100 Classic', 100),
    bw('fomapan-400', 'Foma', 'Fomapan 400 Action', 400),
    bw('holga-400', 'Foma', 'Holga 400', 400, 'fomapan-400'),
    bw('edu-100', 'Arista', 'Edu Ultra 100', 100, 'fomapan-100'),
    bw('edu-400', 'Arista', 'Edu Ultra 400', 400, 'fomapan-400'),
    bw('lady-grey', 'Lomography', 'Lady Grey 400', 400, 'fomapan-400'),
    bw('phoenix', 'Harman', 'Phoenix 200', 200, null, [
      { name: 'Ilford Phoenix 200', slug: 'ilford-phoenix' },
    ]),
    bw('hp5', 'Ilford', 'HP5 Plus', 400),
    bw('fp4', 'Ilford', 'FP4 Plus', 125),
    bw('tri-x', 'Kodak', 'Tri-X 400', 400),
    bw('tmax-400', 'Kodak', 'T-MAX 400', 400),
    bw('finesse', 'Ultrafine', 'Finesse 400', 400),
  ],
  developers: [
    developer('xtol', 'Kodak', 'XTOL', MIXES),
    developer('tmax-dev', 'Kodak', 'T-MAX Developer', MIXES),
    developer('id-11', 'Ilford', 'ID-11', MIXES),
    developer('ilfosol', 'Ilford', 'ILFOSOL 3', MIXES),
    developer('dixactol-ultra', 'Thornton', 'DiXactol Ultra', MIXES),
    developer('fomadon', 'Foma', 'Fomadon Excel', MIXES),
    developer('calbe-r09', 'Calbe', 'R09', MIXES),
    developer('foma-r09', 'Foma', 'Fomadon R09', MIXES),
  ],
  combinations: [
    row('lady-xtol', 'lady-grey', 'xtol', 400, 6.5),
    row('f100-xtol', 'fomapan-100', 'xtol', 100, 5),
    row('f100-xtol-1-1', 'fomapan-100', 'xtol', 100, 9, '2'),
    row('f100-ilfosol', 'fomapan-100', 'ilfosol', 100, 4),
    row('hp5-xtol', 'hp5', 'xtol', 400, 8),
    row('hp5-xtol-1600', 'hp5', 'xtol', 1600, 14),
    row('fp4-xtol', 'fp4', 'xtol', 125, 7),
    row('hp5-id11', 'hp5', 'id-11', 400, 7.5),
    row('trix-xtol', 'tri-x', 'xtol', 400, 6.75),
    row('trix-ilfosol', 'tri-x', 'ilfosol', 400, 7),
    row('tmax-ilfosol', 'tmax-400', 'ilfosol', 400, 6),
    row('tmax-dev-row', 'tmax-400', 'tmax-dev', 400, 6.25),
    row('hp5-ultra', 'hp5', 'dixactol-ultra', 400, 11),
    row('foma-fomadon', 'fomapan-100', 'fomadon', 100, 6),
    row('hp5-calbe', 'hp5', 'calbe-r09', 400, 10),
    row('hp5-foma-r09', 'hp5', 'foma-r09', 400, 10.5),
  ],
};

const search = (query: string) => searchHome(query, DATA);

const group = (query: string, key: 'films' | 'recipes' | 'developers') => {
  const found = search(query).groups.find((g) => g.key === key);
  return found && 'items' in found
    ? (found satisfies Exclude<HomeResultGroup, { key: 'tools' }>)
    : null;
};
const titles = (query: string, key: 'films' | 'recipes' | 'developers') =>
  group(query, key)?.items.map((item) => item.title) ?? [];

describe('a film maker named with a developer', () => {
  it("offers the maker's films instead of answering for one", () => {
    expect(search('foma xtol').answer).toBeNull();
    const choice = group('foma xtol', 'films');
    expect(choice?.label).toBe('Choose a film for Kodak XTOL');
    expect(choice?.items).toEqual([
      {
        title: 'Foma Fomapan 100 Classic',
        detail: 'ISO 100 · recipes at EI 100',
        meta: '2 recipes',
        target: {
          to: '/development',
          search: { film: 'fomapan-100', developer: 'xtol' },
        },
      },
      expect.objectContaining({ title: 'Foma Fomapan 400 Action' }),
      expect.objectContaining({ title: 'Foma Holga 400' }),
    ]);
    expect(suggestHome('foma xtol', DATA)).toEqual([]);
  });

  it("lists only that maker's rows, a shared one once under its base film", () => {
    expect(group('foma xtol', 'recipes')?.total).toBe(3);
    expect(titles('foma xtol', 'recipes')).toEqual([
      'Foma Fomapan 100 Classic in Kodak XTOL Stock',
      'Foma Fomapan 100 Classic in Kodak XTOL 1+1',
      'Foma Fomapan 400 Action in Kodak XTOL Stock',
    ]);
  });

  it("counts a rebrand's family as the maker's", () => {
    expect(titles('arista xtol', 'films')).toEqual([
      'Arista Edu Ultra 100',
      'Arista Edu Ultra 400',
    ]);
    const shared = group('arista xtol', 'recipes')?.items.at(-1);
    expect(shared?.title).toBe('Arista Edu Ultra 400 in Kodak XTOL Stock');
    expect(shared?.target.search).toMatchObject({
      film: 'edu-400',
      recipe: 'lady-xtol',
    });
  });

  it('narrows to the EI typed, bare or after "at"', () => {
    for (const query of ['ilford xtol 1600', 'ilford xtol at 1600']) {
      expect(search(query).answer).toBeNull();
      expect(group(query, 'recipes')?.total).toBe(1);
      expect(group(query, 'films')?.items).toEqual([
        expect.objectContaining({
          title: 'Ilford HP5 Plus',
          target: {
            to: '/development',
            search: { film: 'hp5', developer: 'xtol', iso: '1600' },
          },
        }),
      ]);
    }
    // No row there: nothing is dropped.
    expect(group('ilford xtol at 3200', 'recipes')?.total).toBe(3);
  });

  it('narrows to the dilution typed', () => {
    expect(titles('foma xtol 1+1', 'recipes')).toEqual([
      'Foma Fomapan 100 Classic in Kodak XTOL 1+1',
    ]);
    expect(group('foma xtol 1+9', 'recipes')?.total).toBe(3);
  });

  it('narrows to a dilution that has a name and no ratio', () => {
    const data = {
      films: DATA.films,
      developers: [
        {
          ...developer('hc-110', 'Kodak', 'HC-110', MIXES),
          dilutions: [
            { id: '1', name: 'Dilution B', dilution: '' },
            { id: '2', name: 'Dilution H', dilution: '1:63' },
          ],
        },
      ],
      combinations: [
        row('f100-b', 'fomapan-100', 'hc-110', 100, 5),
        row('f400-h', 'fomapan-400', 'hc-110', 400, 9, '2'),
      ],
    };
    const films = (query: string) =>
      searchHome(query, data).groups.flatMap((g) =>
        g.key === 'films' && 'items' in g
          ? g.items.map((item) => item.target.search)
          : []
      );
    expect(films('foma hc-110 dilution b')).toEqual([
      { film: 'fomapan-100', developer: 'hc-110' },
    ]);
    expect(films('foma hc-110 dilution h')).toContainEqual({
      film: 'fomapan-400',
      developer: 'hc-110',
      dilution: '1:63',
    });
  });

  it("answers for a maker's only film in the developer, marked as a guess", () => {
    const { answer } = search('arista ilfosol');
    expect(answer?.title).toBe('Arista Edu Ultra 100 in Ilford ILFOSOL 3');
    expect(answer?.figure?.value).toBe('4:00');
    expect(answer?.readAs).toEqual([
      { text: 'Arista Edu Ultra 100', assumed: true },
    ]);
  });

  it("reads a maker's film in another maker's developer", () => {
    expect(titles('kodak ilfosol', 'films')).toEqual([
      'Kodak Tri-X 400',
      'Kodak T-MAX 400',
    ]);
  });

  it('keeps the rows, and says whose they are, when the maker has none', () => {
    const { answer } = search('harman id-11');
    expect(answer?.kind).toBe('no_recipe');
    expect(answer?.title).toBe('Harman films in Ilford ID-11');
    expect(answer?.figure).toBeNull();
    expect(answer?.notes).toEqual([
      "No recipe for Harman films in this developer yet. The recipes listed are for other makers' films.",
    ]);
    expect(answer?.link.target.search).toEqual({ developer: 'id-11' });
    expect(group('harman id-11', 'recipes')).toMatchObject({
      label: "Recipes for other makers' films",
      total: 1,
    });
    expect(suggestHome('harman id-11', DATA)).toEqual([]);
  });

  it("reads the developer's own maker as part of its name", () => {
    for (const [query, total] of [
      ['kodak xtol', 7],
      ['ilford id-11', 1],
      ['foma fomadon', 1],
    ] as const) {
      expect(search(query).answer).toBeNull();
      expect(group(query, 'recipes')).toMatchObject({
        label: 'Development recipes',
        total,
      });
    }
    // Two developers share the name: the maker typed settles it.
    expect(titles('foma r09', 'recipes')).toEqual([
      'Ilford HP5 Plus in Foma Fomadon R09 Stock',
    ]);
    // With both makers typed, the other one is the film's.
    expect(group('foma kodak xtol', 'films')?.total).toBe(3);
  });

  it('changes nothing when a film is named', () => {
    for (const [query, title] of [
      ['fomapan 400 xtol', 'Foma Fomapan 400 Action in Kodak XTOL'],
      ['foma 100 xtol', 'Foma Fomapan 100 Classic in Kodak XTOL'],
      ['hp5 xtol', 'Ilford HP5 Plus in Kodak XTOL'],
      ['ilford hp5 xtol', 'Ilford HP5 Plus in Kodak XTOL'],
    ]) {
      const { answer } = search(query);
      expect(answer).toMatchObject({ kind: 'recipe', title, readAs: [] });
    }
  });

  it('waits for the recipes before saying a maker has none', () => {
    const { films, developers } = DATA;
    const result = searchHome('harman id-11', { films, developers });
    expect(result.answer).toBeNull();
    expect(result.pending).toBe(true);
  });

  it('scopes nothing for the word "developer" alone', () => {
    expect(search('arista developer').answer).toBeNull();
    expect(group('arista developer', 'films')?.label).toBe('Film stocks');
  });
});

describe("words of a developer's name", () => {
  it('match no film called by the same word', () => {
    for (const query of ['dixactol ultra', 'dixactol ult']) {
      expect(search(query).answer).toBeNull();
      expect(group(query, 'films')).toBeNull();
      expect(titles(query, 'recipes')).toEqual([
        'Ilford HP5 Plus in Thornton DiXactol Ultra Stock',
      ]);
      expect(suggestHome(query, DATA).map((s) => s.label)).not.toContain(
        'Arista Edu Ultra 100'
      );
    }
    expect(search('tmax developer').answer).toBeNull();
    // Split, as people type it.
    expect(search('t max developer').answer).toBeNull();
    expect(search('t max developer').groups).toEqual(
      search('tmax developer').groups
    );
    expect(search('t max 400 t max developer').answer?.title).toBe(
      'Kodak T-MAX 400 in Kodak T-MAX Developer'
    );
  });

  it('leave a film named by another word alone', () => {
    expect(search('hp5 dixactol ultra').answer?.title).toBe(
      'Ilford HP5 Plus in Thornton DiXactol Ultra'
    );
    expect(search('tmax 400 tmax developer').answer?.title).toBe(
      'Kodak T-MAX 400 in Kodak T-MAX Developer'
    );
  });

  it('still name the film without the developer', () => {
    expect(search('ultra 100 xtol').answer?.title).toBe(
      'Arista Edu Ultra 100 in Kodak XTOL'
    );
  });
});
