/**
 * Catalog answers: recipes for a film and developer, reciprocity for a film,
 * and the grouped lookup results. Everything shown comes from the data; a
 * value the source lacks is reported as missing, never filled in.
 */

import type { Combination, Developer, Film } from '@dorkroom/api';
import { isRecipeUrlDilution } from '../../constants/development-recipes';
import { RECIPROCITY_FILM_TYPES } from '../../constants/reciprocity';
import { reciprocityCalculatorLink } from '../../schemas/reciprocity-calculator.schema';
import { getKnownCombinationDilution } from '../combination-dilution';
import { sameDilution } from '../dilution-parser';
import { calculatePushPull } from '../exposure-calculations';
import { buildFilmSlugIndex, getAllSlugsForFilm } from '../film-alias-resolver';
import { buildFilmRecipeIndex, getFilmRecipeCount } from '../film-recipes';
import { calculateReciprocity } from '../reciprocity-calculations';
import {
  formatTemperature,
  STANDARD_TEMP_C,
  type TemperatureUnit,
  toFahrenheit,
} from '../temperature';
import {
  fact,
  formatClock,
  formatPushPull,
  formatSeconds,
  formatTypedSeconds,
  plural,
  recipeSourceLabel,
  signed,
  sourceFact,
  trimNumber,
} from './format';
import {
  isTypedDilution,
  tokenize,
  type TypedDilution,
  type TypedTemperature,
} from './query';
import type {
  DevelopmentLinkSearch,
  HomeAnswer,
  HomeResultGroup,
  HomeSearchData,
} from './types';

/** The words of a film or developer that matching reads. */
export interface NameWords {
  /** Words of its own name and aliases, without the maker's. */
  own: string[];
  /** Each name's neighbouring words run together ("tmax400", "hp5plus"). */
  joined: string[];
  brand: string[];
}

/** What matching reads of a film or developer. */
interface Named extends NameWords {
  recipes: number;
  /**
   * How many developers (for a film) or films (for a developer) it has
   * recipes with: how widely used it is, which one long datasheet cannot
   * inflate the way it does `recipes`.
   */
  partners: number;
}

export interface FilmEntry extends Named {
  film: Film;
  name: string;
  /** Recipes published under this film, without its rebrand family's. */
  ownRecipes: number;
  /** Reciprocity exponent from the film data, or null when it has none. */
  factor: number | null;
}

export interface DeveloperEntry extends Named {
  developer: Developer;
  name: string;
}

export interface Catalog {
  films: FilmEntry[];
  developers: DeveloperEntry[];
  combinations: readonly Combination[];
  /** Each film's recipes, rebrand family included, by canonical slug. */
  filmRecipes: ReadonlyMap<string, readonly Combination[]>;
  filmBySlug: ReadonlyMap<string, FilmEntry>;
  developerBySlug: ReadonlyMap<string, DeveloperEntry>;
  /** Films and developers have loaded, so any name in a query is known. */
  namesLoaded: boolean;
  /** Films, developers and recipes have all loaded. */
  complete: boolean;
}

/** "Ilford DD-X", "Acufine": the maker, unless the name already starts with it. */
function developerName(developer: Developer): string {
  const maker = tokenize(developer.manufacturer)[0];
  return maker && tokenize(developer.name)[0] === maker
    ? developer.name
    : `${developer.manufacturer} ${developer.name}`;
}

/** Neighbouring words of each name run together: "T-MAX 400" -> "tmax400". */
function joinedWords(names: readonly string[], skip: ReadonlySet<string>) {
  return names.flatMap((name) => {
    const words = tokenize(name).filter((t) => !skip.has(t));
    return words.slice(1).map((word, i) => words[i] + word);
  });
}

export function filmNames(film: Film): NameWords {
  const brand = tokenize(film.brand);
  const brandWords = new Set(brand);
  const names = [film.name, ...film.aliases.map((a) => a.name)];
  return {
    own: tokenize(names.join(' ')).filter((t) => !brandWords.has(t)),
    joined: joinedWords(names, brandWords),
    brand,
  };
}

export function developerNames(developer: Developer): NameWords {
  return {
    own: tokenize(developer.name),
    joined: joinedWords([developer.name], new Set()),
    brand: tokenize(developer.manufacturer),
  };
}

function filmFactor(film: Film): number | null {
  const factor = Number.parseFloat(film.reciprocityFailure ?? '');
  return Number.isFinite(factor) && factor > 0 ? factor : null;
}

let memo: { data: HomeSearchData; catalog: Catalog } | null = null;

/** Index the data for matching. Memoised on the arrays' identity. */
export function getCatalog(data: HomeSearchData): Catalog {
  if (
    memo &&
    memo.data.films === data.films &&
    memo.data.developers === data.developers &&
    memo.data.combinations === data.combinations
  ) {
    return memo.catalog;
  }
  const combinations = data.combinations ?? [];
  const filmIndex = buildFilmRecipeIndex(combinations, [...(data.films ?? [])]);
  const ownRecipes = new Map<string, number>();
  const developerRecipes = new Map<string, number>();
  const developerPartners = new Map<string, Set<string>>();
  for (const c of combinations) {
    ownRecipes.set(c.filmSlug, (ownRecipes.get(c.filmSlug) ?? 0) + 1);
    developerRecipes.set(
      c.developerSlug,
      (developerRecipes.get(c.developerSlug) ?? 0) + 1
    );
    developerPartners.set(
      c.developerSlug,
      (developerPartners.get(c.developerSlug) ?? new Set()).add(c.filmSlug)
    );
  }

  const slugIndex = buildFilmSlugIndex(data.films ?? []);
  const filmBySlug = new Map<string, FilmEntry>();
  const films = (data.films ?? []).map((film) => {
    const entry: FilmEntry = {
      film,
      name: `${film.brand} ${film.name}`,
      ...filmNames(film),
      recipes: getFilmRecipeCount(filmIndex, film.slug),
      ownRecipes: getAllSlugsForFilm(film, slugIndex).reduce(
        (n, slug) => n + (ownRecipes.get(slug) ?? 0),
        0
      ),
      partners: new Set(
        filmIndex.recipesBySlug.get(film.slug)?.map((c) => c.developerSlug)
      ).size,
      factor: filmFactor(film),
    };
    for (const slug of getAllSlugsForFilm(film, slugIndex)) {
      filmBySlug.set(slug, entry);
    }
    return entry;
  });

  const developerBySlug = new Map<string, DeveloperEntry>();
  const developers = (data.developers ?? []).map((developer) => {
    const entry: DeveloperEntry = {
      developer,
      name: developerName(developer),
      ...developerNames(developer),
      recipes: developerRecipes.get(developer.slug) ?? 0,
      partners: developerPartners.get(developer.slug)?.size ?? 0,
    };
    developerBySlug.set(developer.slug, entry);
    return entry;
  });

  const catalog: Catalog = {
    films,
    developers,
    combinations,
    filmRecipes: filmIndex.recipesBySlug,
    filmBySlug,
    developerBySlug,
    namesLoaded: Boolean(data.films && data.developers),
    complete: Boolean(data.films && data.developers && data.combinations),
  };
  memo = { data, catalog };
  return catalog;
}

/* ------------------------------------------------------------------ *
   Matching
 * ------------------------------------------------------------------ */

interface Scored<E> {
  entry: E;
  score: number;
  own: number;
  /** Indexes of the query tokens this entry used. */
  used: number[];
}

const hasLetter = (token: string) => /[a-z]/.test(token);

/**
 * Words in many film names ("HP5 Plus", "Portra 160 Pro"). They count toward
 * a match but never make one on their own: "12s plus half a stop" names no film.
 */
const GENERIC_WORDS = new Set(['plus', 'pro', 'professional', 'classic']);

/** How query tokens met a film or developer's words. */
export interface NameMatch {
  /** Points from words of its own name; a number counts less than a word. */
  own: number;
  /** Points from its maker's words. */
  brand: number;
  /** Indexes of the query tokens this entry used. */
  used: number[];
}

/**
 * Match query tokens against a name, or null when they do not identify it. Its
 * own words count most, its maker's words less, and a bare number ("400") or a
 * generic word ("plus") never identifies one. A word typed whole ("tmax400") or
 * split ("t max") still matches. Empty tokens are spent and skipped.
 */
export function matchesNames(
  entry: NameWords,
  tokens: readonly string[]
): NameMatch | null {
  let own = 0;
  let brand = 0;
  const used = new Set<number>();
  const ownWord = (token: string) =>
    entry.own.includes(token) || entry.joined.includes(token);
  tokens.forEach((token, index) => {
    if (!token) return;
    const letter = hasLetter(token);
    if (
      ownWord(token) ||
      (letter &&
        token.length >= 2 &&
        entry.own.some((word) => word.startsWith(token)))
    ) {
      own += letter ? 2 : 1;
      used.add(index);
    } else if (
      letter &&
      entry.brand.some(
        (word) =>
          word === token || (token.length >= 3 && word.startsWith(token))
      )
    ) {
      brand += 1;
      used.add(index);
    }
  });
  // Two words left over that make one of the name's ("t max" -> "tmax").
  tokens.forEach((token, index) => {
    const next = tokens[index + 1];
    if (
      token &&
      next &&
      !used.has(index) &&
      !used.has(index + 1) &&
      ownWord(token + next)
    ) {
      own += 2;
      used.add(index).add(index + 1);
    }
  });
  const named = [...used].some(
    (index) => hasLetter(tokens[index]) && !GENERIC_WORDS.has(tokens[index])
  );
  return named ? { own, brand, used: [...used] } : null;
}

function score<E extends Named>(
  entry: E,
  tokens: readonly string[]
): Scored<E> {
  const match = matchesNames(entry, tokens);
  return match
    ? {
        entry,
        score: match.own * 3 + match.brand,
        own: match.own,
        used: match.used,
      }
    : { entry, score: 0, own: 0, used: [] };
}

/** Every entry the tokens match, best first, ties to the one with more recipes. */
export function rank<E extends Named>(
  entries: readonly E[],
  tokens: readonly string[]
): Scored<E>[] {
  return entries
    .map((entry) => score(entry, tokens))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || b.entry.recipes - a.entry.recipes);
}

/** The entry the tokens name, if one matches on its own name (not just its maker). */
function best<E extends Named>(
  entries: readonly E[],
  tokens: readonly string[]
): Scored<E> | null {
  return rank(entries, tokens).find((s) => s.own > 0) ?? null;
}

const STOP_WORDS = new Set([
  'at',
  'in',
  'with',
  'for',
  'the',
  'a',
  'of',
  'to',
  'on',
  'how',
  'long',
  'develop',
  'developing',
  'time',
  'times',
  'iso',
  'ei',
  'shot',
  'dev',
  'and',
  'my',
  'recipe',
  'recipes',
  'reciprocity',
  'night',
  'exposure',
  'film',
  'dilution',
  'stock',
  'push',
  'pushed',
  'pull',
  'pulled',
  'rated',
]);

/**
 * A connective, question or tool word that never names a film or developer.
 * Tool words ("reciprocity", "exposure") are found by `toolsForTokens` from
 * the unfiltered words instead.
 */
export const isStopWord = (word: string): boolean => STOP_WORDS.has(word);

/**
 * Names people type that the catalog does not spell out: Kodak's edge codes
 * (TMY is T-MAX 400), a film's number alone, common misspellings.
 */
const ALIASES = new Map([
  ['tmx', ['tmax', '100']],
  ['tmy', ['tmax', '400']],
  ['tmz', ['tmax', 'p3200']],
  ['5222', ['doublex', '5222']],
  ['rodinol', ['rodinal']],
]);

/** The query's words that could name a film, developer or tool. */
export function catalogTokens(text: string): string[] {
  return tokenize(text)
    .filter((t) => !isStopWord(t))
    .flatMap((t) => ALIASES.get(t) ?? [t]);
}

/** A film maker named with a developer, but no film: "arista xtol". */
export interface MakerMatch {
  /** The maker as the catalog spells it, or several joined ("Agfa and AgfaPhoto"). */
  name: string;
  /** The maker's films with a recipe in the developer, most widely used first. */
  films: FilmEntry[];
}

export interface CatalogMatch {
  film: Scored<FilmEntry> | null;
  developer: Scored<DeveloperEntry> | null;
  /** The film is a guess: the words name none, or fit several equally. */
  filmAssumed?: boolean;
  /** Set, with `film` null, when the query names a film maker and no film. */
  maker?: MakerMatch;
  /** The query's tokens, blank where a word is part of the developer's name. */
  filmTokens: readonly string[];
}

/** Blank the tokens a match used, so later matches index the same tokens. */
function withoutUsed(tokens: readonly string[], used: readonly number[]) {
  const spent = new Set(used);
  return tokens.map((t, i) => (spent.has(i) ? '' : t));
}

/** Every word of one of the film's names is in the query, maker aside. */
function namesFilmWhole(entry: FilmEntry, tokens: readonly string[]) {
  const typed = new Set(tokens);
  const maker = new Set(entry.brand);
  return [entry.film.name, ...entry.film.aliases.map((a) => a.name)].some(
    (name) =>
      tokenize(name)
        .filter((word) => !maker.has(word))
        .every((word) => typed.has(word))
  );
}

/** Films the tokens match on their own names, best first. */
function filmsNamed(
  catalog: Catalog,
  tokens: readonly string[]
): Scored<FilmEntry>[] {
  // Published rows settle a tie, not shared ones, so a rebrand's family cannot
  // pull it ahead of the film the words name ("premium 400 dixactol ultra").
  return catalog.films
    .map((entry) => score(entry, tokens))
    .filter((s) => s.own > 0)
    .sort(
      (a, b) => b.score - a.score || b.entry.ownRecipes - a.entry.ownRecipes
    );
}

/** A maker's word, whole or its start ("foma", "lomo" for Lomography). */
const isBrandWord = (brand: readonly string[], token: string) =>
  brand.some(
    (word) => word === token || (token.length >= 3 && word.startsWith(token))
  );

/**
 * Whether a token names a film maker. The start of a maker's name does not
 * count when it also starts a word of another maker's film: "ultra" is Arista
 * Edu Ultra, not Ultrafine.
 */
function isMakerWord(catalog: Catalog, token: string): boolean {
  if (!hasLetter(token) || GENERIC_WORDS.has(token)) return false;
  const makes = ({ brand }: FilmEntry) => isBrandWord(brand, token);
  return (
    catalog.films.some(({ brand }) => brand.includes(token)) ||
    (catalog.films.some(makes) &&
      !catalog.films.some(
        (film) => !makes(film) && film.own.some((w) => w.startsWith(token))
      ))
  );
}

/**
 * Indexes of the tokens that spell a developer's name from its start, two words
 * or more ("dixactol ultra", "luxol ultra" for Luxol Ultra Fine Grain). As in
 * `matchesNames`, a word may be split ("t max developer"). The last word may still be
 * being typed.
 */
function developerNameRun(
  catalog: Catalog,
  tokens: readonly string[]
): number[] {
  const ranked = rank(catalog.developers, tokens);
  for (const { entry, score: points } of ranked) {
    if (points < ranked[0].score) break;
    const words = entry.own.filter((word) => !isStopWord(word));
    for (let start = 0; start < tokens.length - 1; start++) {
      let spelled = 0;
      let end = start;
      while (spelled < words.length && end < tokens.length) {
        const token = tokens[end];
        const word = words[spelled];
        const typing =
          spelled > 0 &&
          end === tokens.length - 1 &&
          token.length >= 2 &&
          word.startsWith(token);
        if (token === word || typing) {
          spelled += 1;
          end += 1;
        } else if (token && token + (tokens[end + 1] ?? '') === word) {
          spelled += 1;
          end += 2;
        } else {
          break;
        }
      }
      if (spelled >= 2) {
        return Array.from({ length: end - start }, (_, i) => start + i);
      }
    }
  }
  return [];
}

/**
 * The tokens a film may be named by. Words that spell a developer's name are
 * blanked when they are all that suggests a film, so "dixactol ultra" does not
 * match films called Ultra. A film named by any other word keeps them.
 */
function tokensForFilm(
  catalog: Catalog,
  tokens: readonly string[]
): readonly string[] {
  const top = filmsNamed(catalog, tokens).at(0);
  if (!top) return tokens;
  const run = developerNameRun(catalog, tokens);
  const inRun = new Set(run);
  const namedElsewhere = top.used.some(
    (index) =>
      hasLetter(tokens[index]) &&
      !inRun.has(index) &&
      !isMakerWord(catalog, tokens[index])
  );
  return namedElsewhere ? tokens : withoutUsed(tokens, run);
}

/**
 * Read a query naming a film maker and a developer, but no film ("foma xtol",
 * "harman id-11"), or null when it is not one. A word that is the developer's
 * own maker ("kodak xtol", "ilford id-11") is part of the developer's name and
 * scopes nothing. A maker with one film in the developer is read as that film,
 * marked as assumed; otherwise `maker` holds the films to choose from.
 */
function matchMaker(
  catalog: Catalog,
  tokens: readonly string[],
  filmTokens: readonly string[]
): CatalogMatch | null {
  const makerWords = filmTokens.flatMap((token, index) =>
    token && isMakerWord(catalog, token) ? [index] : []
  );
  if (makerWords.length === 0) return null;
  const film = filmsNamed(catalog, filmTokens).at(0);
  const isMaker = new Set(makerWords);
  if (film?.used.some((index) => !isMaker.has(index))) return null;

  const developers = rank(
    catalog.developers,
    withoutUsed(tokens, makerWords)
  ).filter((s) => s.own > 0);
  const makesDeveloper = ({ entry }: Scored<DeveloperEntry>) =>
    makerWords.some((index) => isBrandWord(entry.brand, tokens[index]));
  const developer =
    developers.find(
      (s) => s.score === developers[0].score && makesDeveloper(s)
    ) ?? developers.at(0);
  if (!developer) return null;
  const { entry } = developer;

  const developerWords = new Set(entry.own);
  const filmMakers = makerWords
    .map((index) => tokens[index])
    .filter(
      (token) => !isBrandWord(entry.brand, token) && !developerWords.has(token)
    );
  const match = { developer: score(entry, tokens), filmTokens };
  if (filmMakers.length === 0) return { film: null, ...match };
  // "arista developer" names no developer in particular.
  if (developer.used.every((index) => tokens[index] === 'developer')) {
    return null;
  }

  // An alias can carry another maker's name (Agfa APX 100 is AgfaPhoto's).
  const made = catalog.films.filter((f) =>
    filmMakers.some((t) => isBrandWord(f.brand, t) || f.own.includes(t))
  );
  const films = made
    .filter((f) => recipesOf(catalog, { film: f, developer: entry }).length > 0)
    .toSorted((a, b) => b.partners - a.partners || b.recipes - a.recipes);
  if (films.length === 1) {
    return { film: score(films[0], filmTokens), filmAssumed: true, ...match };
  }
  const brands = new Set(
    made
      .filter((f) => filmMakers.some((t) => isBrandWord(f.brand, t)))
      .map((f) => f.film.brand)
  );
  return {
    film: null,
    maker: { name: [...brands].join(' and '), films },
    ...match,
  };
}

/** What a query names: a film, a developer, or a film maker with a developer. */
export function matchCatalog(
  catalog: Catalog,
  tokens: readonly string[]
): CatalogMatch {
  const filmTokens = tokensForFilm(catalog, tokens);
  return (
    matchMaker(catalog, tokens, filmTokens) ??
    matchPair(catalog, tokens, filmTokens)
  );
}

function matchPair(
  catalog: Catalog,
  tokens: readonly string[],
  filmTokens: readonly string[]
): CatalogMatch {
  const pairOf = (film: Scored<FilmEntry> | null): CatalogMatch => ({
    film,
    developer: best(catalog.developers, withoutUsed(tokens, film?.used ?? [])),
    filmTokens,
  });
  const films = filmsNamed(catalog, filmTokens);
  const top = pairOf(films[0] ?? null);
  const developer = top.developer?.entry;
  if (!top.film || !developer || top.film.entry.recipes > 0) return top;
  const tied = films.filter((s) => s.score === films[0].score);
  if (tied.some((s) => namesFilmWhole(s.entry, tokens))) return top;
  // Words that fit several films equally ("arista 400"): a film with no recipes
  // gives way to one that also accounts for every word. No tied film has rows
  // of its own here, so only a rebrand family can ever move the answer.
  const readings = tied.filter((s) => {
    const { developer: other } = pairOf(s);
    const spent = new Set([...s.used, ...(other?.used ?? [])]);
    return (
      other?.entry === developer && tokens.every((t, i) => !t || spent.has(i))
    );
  });
  const film =
    readings.find(
      (s) => recipesOf(catalog, { film: s.entry, developer }).length > 0
    ) ?? readings.find((s) => s.entry.recipes > 0);
  return film ? { ...pairOf(film), filmAssumed: true } : top;
}

/* ------------------------------------------------------------------ *
   Recipes
 * ------------------------------------------------------------------ */

type RecipeAnswer = Extract<HomeAnswer, { kind: 'recipe' | 'no_recipe' }>;

/** `filmSlug` is the film asked about, which on a shared recipe is not the row's. */
function recipeLink(
  combination: Combination,
  dilution: string | null,
  filmSlug = combination.filmSlug
): DevelopmentLinkSearch {
  return {
    film: filmSlug,
    developer: combination.developerSlug,
    iso: String(combination.shootingIso),
    dilution: dilution && isRecipeUrlDilution(dilution) ? dilution : undefined,
    recipe: combination.uuid,
  };
}

/**
 * The recipes for a film, a developer, or both (a film's aliases and rebrand
 * family count as the film). With neither given, none.
 */
export function recipesOf(
  catalog: Catalog,
  { film, developer }: { film?: FilmEntry; developer?: DeveloperEntry }
): Combination[] {
  if (!film && !developer) return [];
  const recipes = film
    ? (catalog.filmRecipes.get(film.film.slug) ?? [])
    : catalog.combinations;
  return recipes.filter(
    (c) => !developer || c.developerSlug === developer.developer.slug
  );
}

interface RecipeWish {
  iso: number | null;
  dilution: TypedDilution | null;
  temperature: TypedTemperature | null;
  /** The film is a guess, so the answer says how it read the query. */
  filmAssumed?: boolean;
}

/**
 * A temperature in the viewer's unit ("20°C" or "68°F"), from Celsius and,
 * when the source has it, its own Fahrenheit value.
 */
const temperatureIn = (
  unit: TemperatureUnit,
  celsius: number,
  fahrenheit = toFahrenheit(celsius)
) =>
  formatTemperature(unit === 'celsius' ? celsius : fahrenheit, unit, {
    trimTrailingZero: true,
  });
const OTHER_UNIT = { celsius: 'fahrenheit', fahrenheit: 'celsius' } as const;

export function recipeAnswer(
  catalog: Catalog,
  film: FilmEntry,
  developer: DeveloperEntry,
  wish: RecipeWish,
  unit: TemperatureUnit = 'celsius'
): RecipeAnswer {
  const title = `${film.name} in ${developer.name}`;
  const readAs = wish.filmAssumed ? [{ text: film.name, assumed: true }] : [];
  const all = recipesOf(catalog, { film, developer });
  if (all.length === 0) {
    return {
      kind: 'no_recipe',
      title,
      badge: 'No recipe',
      readAs,
      figure: null,
      facts: [],
      notes: [
        `No recipe for this pair yet.${film.recipes ? ` ${film.film.name} has ${plural(film.recipes, 'recipe')} in other developers.` : ''}`,
      ],
      footnote: null,
      link: {
        label: `Browse ${film.film.name} recipes`,
        target: { to: '/development', search: { film: film.film.slug } },
      },
    };
  }

  const dilutionOf = (c: Combination) =>
    getKnownCombinationDilution(c, developer.developer);
  const iso = wish.iso ?? film.film.isoSpeed;
  let candidates = all.filter((c) => c.shootingIso === iso);
  const isoMissing = candidates.length === 0;
  if (isoMissing) candidates = all;
  let dilutionMissing = false;
  if (wish.dilution) {
    const wanted = wish.dilution;
    const matching = candidates.filter((c) =>
      isTypedDilution(dilutionOf(c), wanted)
    );
    dilutionMissing = matching.length === 0;
    if (!dilutionMissing) candidates = matching;
  }
  const temperature = wish.temperature?.celsius ?? STANDARD_TEMP_C;
  const dilutionRank = (c: Combination) => {
    const d = dilutionOf(c)?.toLowerCase();
    return d === 'stock' ? 0 : d === '1+1' ? 1 : 2;
  };
  const recipe = candidates.toSorted(
    (a, b) =>
      Math.abs(a.temperatureC - temperature) -
        Math.abs(b.temperatureC - temperature) ||
      Math.abs(a.shootingIso - iso) - Math.abs(b.shootingIso - iso) ||
      dilutionRank(a) - dilutionRank(b)
  )[0];
  const dilution = dilutionOf(recipe);
  const speeds = [...new Set(all.map((c) => c.shootingIso))].sort(
    (a, b) => a - b
  );

  const notes: string[] = [];
  const alsoAt = speeds.filter((ei) => ei !== recipe.shootingIso);
  // An EI typed but not in the data is said up front, never left to the small
  // "Rated at", so the figure cannot pass for that EI's time.
  const notices: string[] = [];
  if (isoMissing && wish.iso !== null) {
    notices.push(
      `No EI ${wish.iso} recipe for this pair. Showing EI ${recipe.shootingIso}.${alsoAt.length ? ` Also at EI ${alsoAt.join(', ')}.` : ''}`
    );
  }
  // So is a temperature typed but not in the data, in the unit it was typed
  // in (and the viewer's, when that differs).
  const typed = wish.temperature;
  if (typed && recipe.temperatureC !== typed.celsius) {
    const both = (celsius: number, fahrenheit: number) =>
      `${temperatureIn(typed.unit, celsius, fahrenheit)}${typed.unit === unit ? '' : ` (${temperatureIn(unit, celsius, fahrenheit)})`}`;
    notices.push(
      `No recipe at ${both(typed.celsius, typed.fahrenheit)}. This one is at ${both(recipe.temperatureC, recipe.temperatureF)}.`
    );
  }
  if (isoMissing && wish.iso === null) {
    notes.push(
      `No recipe at box speed (EI ${iso}) for this pair. Recipes exist at EI ${speeds.join(', ')}.`
    );
  }
  if (wish.dilution && dilutionMissing) {
    notes.push(
      `No recipe at ${wish.dilution.label} for this pair. Showing ${dilution ?? 'one whose dilution is not known'}.`
    );
  }
  const others = all.filter((c) => c !== recipe);
  const otherSpeeds = [...new Set(others.map((c) => c.shootingIso))].sort(
    (a, b) => a - b
  );

  return {
    kind: 'recipe',
    title,
    badge: recipeSourceLabel(recipe.tags),
    readAs,
    notice: notices.length ? notices.join(' ') : undefined,
    figure: {
      value: formatClock(recipe.timeMinutes),
      unit: 'min',
      caption: `at ${temperatureIn(unit, recipe.temperatureC, recipe.temperatureF)} (${temperatureIn(OTHER_UNIT[unit], recipe.temperatureC, recipe.temperatureF)})`,
    },
    facts: [
      fact('Dilution', dilution ?? 'Not known'),
      fact(
        'Rated at',
        `EI ${recipe.shootingIso}`,
        formatPushPull(
          calculatePushPull(recipe.shootingIso, film.film.isoSpeed)
        )
      ),
      fact(
        'Agitation',
        recipe.agitationMethod
          ? recipe.agitationMethod.charAt(0).toUpperCase() +
              recipe.agitationMethod.slice(1)
          : null
      ),
      sourceFact(recipe.infoSource),
    ],
    notes,
    footnote:
      others.length === 0
        ? 'The only recipe for this pair.'
        : `${plural(others.length, 'other recipe')} for this pair, at EI ${otherSpeeds.join(', ')}`,
    link: {
      label: 'Open recipe',
      target: {
        to: '/development',
        search: recipeLink(recipe, dilution, film.film.slug),
      },
    },
  };
}

/**
 * The answer for a maker with no recipe in a developer ("harman id-11"): that
 * it has none, and that the recipes listed are other makers'.
 */
export function makerAnswer(
  catalog: Catalog,
  maker: MakerMatch,
  developer: DeveloperEntry
): RecipeAnswer | null {
  if (maker.films.length > 0) return null;
  const others = recipesOf(catalog, { developer }).length > 0;
  return {
    kind: 'no_recipe',
    title: `${maker.name} films in ${developer.name}`,
    badge: 'No recipe',
    readAs: [],
    figure: null,
    facts: [],
    notes: [
      `No recipe for ${maker.name} films in this developer yet.${others ? " The recipes listed are for other makers' films." : ''}`,
    ],
    footnote: null,
    link: {
      label: others
        ? `Browse ${developer.developer.name} recipes`
        : 'Open Development',
      target: {
        to: '/development',
        search: others ? { developer: developer.developer.slug } : {},
      },
    },
  };
}

/* ------------------------------------------------------------------ *
   Reciprocity
 * ------------------------------------------------------------------ */

type ReciprocityAnswer = Extract<HomeAnswer, { kind: 'reciprocity' }>;

/** The metered time a reciprocity answer assumes when none was typed. */
const DEFAULT_METERED_SECONDS = 30;

/**
 * The reciprocity calculator's own preset for a film, when one has the same
 * factor and its label's words are all in the film's name (or an alias).
 */
function reciprocityPreset(entry: FilmEntry): string | null {
  const words = new Set([...entry.brand, ...entry.own]);
  const preset = RECIPROCITY_FILM_TYPES.find(
    (p) =>
      p.factor === entry.factor && tokenize(p.label).every((w) => words.has(w))
  );
  return preset?.value ?? null;
}

export function reciprocityAnswer(
  entry: FilmEntry & { factor: number },
  seconds: number | null
): ReciprocityAnswer | null {
  const metered = seconds ?? DEFAULT_METERED_SECONDS;
  const preset = reciprocityPreset(entry);
  const result = calculateReciprocity({
    meteredSeconds: metered,
    filmType: preset ?? 'custom',
    customFactor: entry.factor,
  });
  if (!result) return null;
  const meteredText = formatTypedSeconds(metered);
  return {
    kind: 'reciprocity',
    title: `${entry.name} for ${meteredText} metered`,
    badge: 'Reciprocity',
    readAs: [
      { text: entry.name, assumed: false },
      {
        text: `${meteredText} metered${seconds === null ? ' (default)' : ''}`,
        assumed: seconds === null,
      },
    ],
    figure: {
      value: formatSeconds(result.adjustedTime),
      unit: null,
      caption: 'corrected exposure',
    },
    facts: [
      fact('Factor', trimNumber(entry.factor, 2)),
      fact('Formula', `t^${trimNumber(entry.factor, 2)}`),
      fact(
        'Extra',
        `${signed(Math.log2(result.adjustedTime / metered), 1)} stops`
      ),
      fact('Source', 'Film database'),
    ],
    notes:
      seconds === null
        ? [
            `Assumed ${meteredText} metered. Add a time, like “${entry.film.name.toLowerCase()} 2m”.`,
          ]
        : [],
    footnote: 'Bracket long exposures; reciprocity data is a starting point.',
    link: {
      label: 'Open in Reciprocity',
      target: {
        to: '/reciprocity',
        search: reciprocityCalculatorLink.build({
          filmType: preset ?? 'custom',
          meteredTime: `${trimNumber(metered, 2)}s`,
          customFactor: preset ? undefined : entry.factor,
        }),
      },
    },
  };
}

/* ------------------------------------------------------------------ *
   Grouped results
 * ------------------------------------------------------------------ */

const FILM_TYPES = new Map([
  ['bw', 'B&W negative'],
  ['color', 'Colour negative'],
  ['slide', 'Slide'],
]);

/** How many of a maker's films the choice lists. */
const MAX_FILM_CHOICES = 6;

type CatalogGroup = Exclude<HomeResultGroup, { key: 'tools' }>;

/** A maker's recipes in a developer, each under the maker's film it is for. */
interface MakerRecipes {
  films: { film: FilmEntry; recipes: Combination[] }[];
  /** Every recipe once, though a rebrand family shares it. */
  recipes: Combination[];
  filmOf: ReadonlyMap<Combination, FilmEntry>;
  /** What was typed and has recipes, to carry into the links. */
  iso: number | null;
  dilution: TypedDilution | null;
}

/**
 * The recipes of a maker's films in a developer, narrowed to the EI and the
 * dilution typed when any recipe has them.
 */
function makerRecipes(
  catalog: Catalog,
  maker: MakerMatch,
  developer: DeveloperEntry,
  wish: Pick<RecipeWish, 'iso' | 'dilution'>
): MakerRecipes {
  const filmOf = new Map<Combination, FilmEntry>();
  let films = maker.films.map((film) => ({
    film,
    recipes: recipesOf(catalog, { film, developer }),
  }));
  let { iso } = wish;
  let { dilution } = wish;
  /** Keep the matching recipes, if there are any. */
  const narrow = (matches: (c: Combination) => boolean): boolean => {
    const kept = films
      .map(({ film, recipes }) => ({ film, recipes: recipes.filter(matches) }))
      .filter(({ recipes }) => recipes.length > 0);
    if (kept.length === 0) return false;
    films = kept;
    return true;
  };
  if (!narrow((c) => c.shootingIso === iso)) iso = null;
  const wanted = dilution;
  if (
    wanted === null ||
    !narrow((c) =>
      isTypedDilution(
        getKnownCombinationDilution(c, developer.developer),
        wanted
      )
    )
  ) {
    dilution = null;
  }
  for (const { film, recipes } of films) {
    for (const c of recipes) {
      // A shared recipe goes under the film it was published for, else the
      // family's base film, else the most widely used.
      const published = catalog.filmBySlug.get(c.filmSlug)?.film;
      if (
        !filmOf.has(c) ||
        film.film === published ||
        (film.film.slug === published?.baseFilmSlug &&
          filmOf.get(c)?.film !== published)
      ) {
        filmOf.set(c, film);
      }
    }
  }
  return { films, recipes: [...filmOf.keys()], filmOf, iso, dilution };
}

/** The films to choose from when a maker has several in the developer named. */
function filmChoices(
  { films, iso, dilution }: MakerRecipes,
  developer: DeveloperEntry
): CatalogGroup {
  return {
    key: 'films',
    label: `Choose a film for ${developer.name}`,
    total: films.length,
    items: films.slice(0, MAX_FILM_CHOICES).map(({ film, recipes }) => {
      const speeds = [...new Set(recipes.map((c) => c.shootingIso))].sort(
        (a, b) => a - b
      );
      // As the recipe writes it, since it may have a name and no ratio.
      const mix =
        dilution &&
        getKnownCombinationDilution(recipes[0], developer.developer);
      return {
        title: film.name,
        detail: `ISO ${film.film.isoSpeed} · recipes at EI ${speeds.join(', ')}`,
        meta: plural(recipes.length, 'recipe'),
        target: {
          to: '/development',
          search: {
            film: film.film.slug,
            developer: developer.developer.slug,
            iso: iso === null ? undefined : String(iso),
            dilution: mix && isRecipeUrlDilution(mix) ? mix : undefined,
          },
        },
      };
    }),
  };
}

/** What the recipes group is called: whose recipes it lists. */
function recipesLabel(match: CatalogMatch, answered: boolean): string {
  if (answered) return 'Other recipes for this pair';
  return match.maker?.films.length === 0
    ? "Recipes for other makers' films"
    : 'Development recipes';
}

/**
 * The grouped matches for a query. With `answered` (the uuid of the recipe
 * the answer shows), the recipes group lists the pair's other recipes, the
 * ones the answer's footnote counts. When the query names a maker with several
 * films in the developer, they come first as a choice, in place of the films
 * the words match, and the recipes are those films' own.
 */
export function catalogGroups(
  catalog: Catalog,
  tokens: readonly string[],
  match: CatalogMatch,
  wish: Pick<RecipeWish, 'iso' | 'dilution'>,
  unit: TemperatureUnit = 'celsius',
  answered?: string
): HomeResultGroup[] {
  const groups: HomeResultGroup[] = [];
  const film = match.film?.entry;
  const developer = match.developer?.entry;
  const { iso } = wish;
  const scoped =
    match.maker && match.maker.films.length > 0 && developer
      ? makerRecipes(catalog, match.maker, developer, wish)
      : null;
  if (scoped && developer) groups.push(filmChoices(scoped, developer));

  let recipes = scoped?.recipes ?? recipesOf(catalog, { film, developer });
  if (answered) {
    recipes = recipes.filter((c) => c.uuid !== answered);
  } else if (!scoped && iso !== null) {
    const atIso = recipes.filter((c) => c.shootingIso === iso);
    if (atIso.length) recipes = atIso;
  }
  recipes = recipes.toSorted(
    (a, b) =>
      Math.abs(a.temperatureC - STANDARD_TEMP_C) -
        Math.abs(b.temperatureC - STANDARD_TEMP_C) ||
      a.shootingIso - b.shootingIso
  );
  if (recipes.length) {
    groups.push({
      key: 'recipes',
      label: recipesLabel(match, answered !== undefined),
      total: recipes.length,
      items: recipes.slice(0, 4).map((c) => {
        const asked = film ?? scoped?.filmOf.get(c);
        const f = asked ?? catalog.filmBySlug.get(c.filmSlug);
        const d = catalog.developerBySlug.get(c.developerSlug);
        const dilution = getKnownCombinationDilution(c, d?.developer);
        return {
          title: `${f?.name ?? c.filmSlug} in ${d?.name ?? c.developerSlug} ${dilution ?? '(dilution not known)'}`,
          detail: `EI ${c.shootingIso} · ${temperatureIn(unit, c.temperatureC, c.temperatureF)} · ${recipeSourceLabel(c.tags)}`,
          meta: formatClock(c.timeMinutes),
          target: {
            to: '/development',
            search: recipeLink(c, dilution, asked?.film.slug),
          },
        };
      }),
    });
  }

  const films = scoped ? [] : rank(catalog.films, match.filmTokens);
  if (films.length) {
    groups.push({
      key: 'films',
      label: 'Film stocks',
      total: films.length,
      items: films.slice(0, 3).map(({ entry }) => ({
        title: entry.name,
        detail: `${FILM_TYPES.get(entry.film.colorType) ?? 'Film'} · ISO ${entry.film.isoSpeed}${entry.film.discontinued ? ' · discontinued' : ''}`,
        meta: entry.recipes
          ? plural(entry.recipes, 'recipe')
          : entry.factor
            ? `reciprocity ${trimNumber(entry.factor, 2)}`
            : '',
        target: { to: '/films', search: { film: entry.film.slug } },
      })),
    });
  }

  const developers = rank(catalog.developers, tokens);
  if (developers.length) {
    groups.push({
      key: 'developers',
      label: 'Developers',
      total: developers.length,
      items: developers.slice(0, 3).map(({ entry }) => {
        const dilutions = entry.developer.dilutions.map(
          (d) => d.dilution || d.name
        );
        return {
          title: entry.name,
          detail: `${dilutions.slice(0, 4).join(' · ')}${dilutions.length > 4 ? ' …' : ''}`,
          meta: plural(entry.recipes, 'recipe'),
          target: {
            to: '/development',
            search: { developer: entry.developer.slug },
          },
        };
      }),
    });
  }
  return groups;
}
