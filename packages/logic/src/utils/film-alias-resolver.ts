import type { Film } from '@dorkroom/api';
import { debugWarn } from './debug-logger';

/**
 * Build an index mapping all slugs (canonical + aliases) to their Film.
 * Enables O(1) lookups for alias resolution.
 *
 * A film's own slug always means that film, so an alias counts only where no
 * film has the slug. If two films claim the same free alias, the one whose own
 * slug sorts first gets it. The answer never depends on the order of `films`.
 */
export function buildFilmSlugIndex(films: readonly Film[]): Map<string, Film> {
  const index = new Map(films.map((film) => [film.slug, film]));
  const ownSlugs = new Set(index.keys());
  for (const film of films) {
    for (const { slug: aliasSlug } of film.aliases) {
      const prior = index.get(aliasSlug);
      if (!prior) {
        index.set(aliasSlug, film);
        continue;
      }
      if (prior.slug === film.slug) continue;
      const isOwnSlug = ownSlugs.has(aliasSlug);
      const winner = isOwnSlug || prior.slug < film.slug ? prior : film;
      index.set(aliasSlug, winner);
      debugWarn(
        isOwnSlug
          ? `[film-alias-resolver] Alias "${aliasSlug}" of "${film.slug}" is another film's own slug, so the alias is ignored`
          : `[film-alias-resolver] Alias "${aliasSlug}" claimed by both "${prior.slug}" and "${film.slug}", using "${winner.slug}"`
      );
    }
  }
  return index;
}

/**
 * Get the base/OEM film for a rebranded film.
 */
export function getBaseFilm(
  film: Film,
  index: Map<string, Film>
): Film | undefined {
  if (!film.baseFilmSlug) return undefined;
  return index.get(film.baseFilmSlug);
}

/**
 * Every slug that means this film: its own and its aliases, without an alias
 * that `index` (from `buildFilmSlugIndex`) gives to another film. Otherwise
 * that film's recipes would be listed under this one.
 */
export function getAllSlugsForFilm(
  film: Film,
  index: ReadonlyMap<string, Film>
): string[] {
  return [film.slug, ...film.aliases.map((alias) => alias.slug)].filter(
    (slug) => (index.get(slug) ?? film).slug === film.slug
  );
}
