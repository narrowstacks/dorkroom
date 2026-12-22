import type { Developer, Film } from '@dorkroom/api';
import type { CustomRecipeFilter } from '../schemas/development-recipes.schema';

export interface RecipeUrlParams {
  /** Free-text recipe search. */
  q?: string;
  film?: string;
  developer?: string;
  dilution?: string;
  iso?: string;
  /** Retired filter. Read only so the param is managed, and removed on write. */
  developerType?: string;
  recipeType?: CustomRecipeFilter;
  favorites?: string;
  recipe?: string;
  source?: 'share';
  /** @deprecated Use `favorites` and `recipeType` instead */
  view?: 'favorites' | 'custom';
}

/**
 * A flat search as the host's router holds it: one string per param, absent
 * params undefined. Unmanaged params (`utm_*`) may be present too.
 */
export type RecipeUrlSearch = Readonly<Record<string, string | undefined>>;

/**
 * Turns the current search into the next one. The host applies it to the
 * search it holds at write time, so a param another writer added since is
 * carried through.
 */
export type RecipeUrlSearchUpdater = (prev: RecipeUrlSearch) => RecipeUrlSearch;

/**
 * How `useRecipeUrlState` reaches the URL without touching a browser API: the
 * current search, and a writer the host must apply as a history *replace*
 * that keeps the hash (the web app wires both to TanStack Router).
 */
export interface RecipeUrlBinding {
  search: RecipeUrlSearch;
  replaceSearch: (update: RecipeUrlSearchUpdater) => void;
  /**
   * The same as a new history entry, so Back returns to the page as it was
   * before a recipe opened. Without it that write is a replace too.
   */
  pushSearch?: (update: RecipeUrlSearchUpdater) => void;
}

export interface InitialUrlState {
  /**
   * Free-text search seed. Read once at mount through
   * `readRecipeUrlSearchQuery(search)` (it needs no catalogue data, so it does not wait
   * for the films/developers load the rest of this state does). The URL hook's
   * derived `initialUrlState` deliberately leaves it out, so the one-shot
   * applier cannot overwrite what was typed while data was loading.
   */
  searchQuery?: string;
  selectedFilm?: Film;
  selectedDeveloper?: Developer;
  dilutionFilter?: string;
  isoFilter?: string;
  customRecipeFilter?: CustomRecipeFilter;
  favoritesOnly?: boolean;
  recipeId?: string;
  fromUrl?: boolean;
  /** The URL carried `source=share`, i.e. a link another user handed over. */
  fromShare?: boolean;
}

export interface UrlValidationConfig {
  maxSlugLength: number;
  isoRange: {
    min: number;
    max: number;
  };
}

export interface UrlValidationResult {
  isValid: boolean;
  sanitized: RecipeUrlParams;
  errors: string[];
}
