import type { Combination, Developer, Film } from '@dorkroom/api';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { isRecipeUrlDilution } from '../../constants/development-recipes';
import { customRecipeFilterSchema } from '../../schemas/development-recipes.schema';
import type {
  InitialUrlState,
  RecipeUrlBinding,
  RecipeUrlParams,
  RecipeUrlSearch,
  UrlValidationConfig,
  UrlValidationResult,
} from '../../types/development-recipes-url';
import type { ImportedCustomRecipe } from './use-custom-recipe-sharing';
import { useCustomRecipeSharing } from './use-custom-recipe-sharing';

const VALIDATION_CONFIG: UrlValidationConfig = {
  maxSlugLength: 100,
  isoRange: { min: 6, max: 25600 },
};

/**
 * Every query param the recipes page reads or writes. This module is the only
 * writer of these keys; params outside the list (e.g. `utm_*`) are carried
 * through untouched.
 */
const MANAGED_QUERY_KEYS: Array<keyof RecipeUrlParams> = [
  'q',
  'film',
  'developer',
  'dilution',
  'iso',
  'developerType',
  'recipeType',
  'favorites',
  'recipe',
  'source',
  'view',
];

const isManagedKey = (key: string): key is keyof RecipeUrlParams =>
  MANAGED_QUERY_KEYS.some((managed) => managed === key);

/**
 * Convert managed URL search parameters into a recipe parameter object.
 */
const parseSearchParams = (search: RecipeUrlSearch): RecipeUrlParams => {
  const result: RecipeUrlParams = {};

  MANAGED_QUERY_KEYS.forEach((key) => {
    const value = search[key];
    if (!value) return;

    switch (key) {
      case 'source':
        if (value === 'share') {
          result.source = 'share';
        }
        break;
      case 'view':
        if (value === 'favorites' || value === 'custom') {
          result.view = value;
        }
        break;
      case 'recipeType': {
        const recipeType = customRecipeFilterSchema.safeParse(value);
        if (recipeType.success) {
          result.recipeType = recipeType.data;
        }
        break;
      }
      case 'favorites':
        if (value === 'true') {
          result.favorites = 'true';
        }
        break;
      default:
        result[key] = value;
    }
  });

  return result;
};

/**
 * The managed params of a search, as one string. Parsing is keyed on it, so
 * the parsed params keep their identity until a managed param actually
 * changes, whatever the host does with the search object's identity.
 */
const managedSearchKey = (search: RecipeUrlSearch): string =>
  JSON.stringify(MANAGED_QUERY_KEYS.map((key) => search[key] ?? null));

const managedSearchKeySchema = z.array(z.string().nullable());

const parseManagedSearchKey = (key: string): RecipeUrlParams => {
  const values = managedSearchKeySchema.parse(JSON.parse(key));
  const search: Record<string, string | undefined> = {};
  MANAGED_QUERY_KEYS.forEach((name, index) => {
    search[name] = values[index] ?? undefined;
  });
  return parseSearchParams(search);
};

/**
 * The next search after writing `params`: every unmanaged param (`utm_*` and
 * the like) is carried through in its place, the managed ones are replaced
 * wholesale and follow in their canonical order, and empty values are left
 * out.
 */
export const applyRecipeUrlParams = (
  prev: RecipeUrlSearch,
  params: RecipeUrlParams
): RecipeUrlSearch => {
  const next: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(prev)) {
    if (!isManagedKey(key) && value !== undefined) next[key] = value;
  }
  MANAGED_QUERY_KEYS.forEach((key) => {
    const value = params[key];
    if (value) next[key] = value;
  });
  return next;
};

/**
 * The free-text search carried in the URL (`?q=`), for seeding the search
 * state at mount. Unlike the other params it needs no catalogue data to
 * resolve, so it is read up front instead of waiting for films and developers
 * to load; the search box is filled on first paint.
 */
export const readRecipeUrlSearchQuery = (search: RecipeUrlSearch): string =>
  parseSearchParams(search).q ?? '';

/**
 * Find a film entity by slug helper.
 */
export const slugToFilm = (slug: string, films: Film[]): Film | null => {
  if (!slug || !films.length) return null;
  return (
    films.find(
      (film) => film.slug === slug || film.aliases.some((a) => a.slug === slug)
    ) || null
  );
};

/**
 * Convert a film entity to its slug string.
 */
export const filmToSlug = (film: Film | null): string => film?.slug || '';

/**
 * Find a developer entity by slug helper.
 */
export const slugToDeveloper = (
  slug: string,
  developers: Developer[]
): Developer | null => {
  if (!slug || !developers.length) return null;
  return developers.find((developer) => developer.slug === slug) || null;
};

/**
 * Convert a developer entity to its slug string.
 */
export const developerToSlug = (developer: Developer | null): string =>
  developer?.slug || '';

/**
 * Validate and sanitize recipe URL parameters against expected formats.
 */
export const validateUrlParams = (
  params: RecipeUrlParams
): UrlValidationResult => {
  const errors: string[] = [];
  const sanitized: RecipeUrlParams = {};

  // Free text: any value is a valid query.
  if (params.q) {
    sanitized.q = params.q;
  }

  if (params.film) {
    if (params.film.length > VALIDATION_CONFIG.maxSlugLength) {
      errors.push('Film slug too long');
    } else if (/^[a-z0-9-]+$/.test(params.film)) {
      sanitized.film = params.film;
    } else {
      errors.push('Invalid film slug format');
    }
  }

  if (params.developer) {
    if (params.developer.length > VALIDATION_CONFIG.maxSlugLength) {
      errors.push('Developer slug too long');
    } else if (/^[a-z0-9-]+$/.test(params.developer)) {
      sanitized.developer = params.developer;
    } else {
      errors.push('Invalid developer slug format');
    }
  }

  if (params.iso) {
    if (params.iso === 'boxspeed') {
      sanitized.iso = params.iso;
    } else {
      const isoNum = parseInt(params.iso, 10);
      if (
        Number.isNaN(isoNum) ||
        isoNum < VALIDATION_CONFIG.isoRange.min ||
        isoNum > VALIDATION_CONFIG.isoRange.max
      ) {
        errors.push('Invalid ISO value');
      } else {
        // Store the canonicalised integer, not the raw input — otherwise a
        // value like '400abc' passes the range check (parseInt is lenient)
        // but never matches shootingIso.toString() downstream, silently
        // emptying the results with no visible or clearable cause.
        sanitized.iso = String(isoNum);
      }
    }
  }

  const { dilution } = params;
  if (dilution) {
    if (isRecipeUrlDilution(dilution)) {
      sanitized.dilution = dilution;
    } else {
      errors.push('Invalid dilution format');
    }
  }

  if (params.recipeType) {
    const recipeType = customRecipeFilterSchema.safeParse(params.recipeType);
    if (recipeType.success) {
      sanitized.recipeType = recipeType.data;
    } else {
      errors.push('Invalid recipe type');
    }
  }

  if (params.favorites === 'true') {
    sanitized.favorites = 'true';
  }

  if (params.recipe) {
    if (
      params.recipe.match(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      ) ||
      params.recipe.match(/^[A-Za-z0-9_-]{20,}$/)
    ) {
      sanitized.recipe = params.recipe;
    } else {
      errors.push('Invalid recipe format');
    }
  }

  if (params.source === 'share') {
    sanitized.source = 'share';
  }

  // Legacy `view` param (backward compat)
  if (params.view) {
    if (params.view === 'favorites' || params.view === 'custom') {
      sanitized.view = params.view;
    } else {
      errors.push('Invalid view format');
    }
  }

  return {
    isValid: errors.length === 0,
    sanitized,
    errors,
  };
};

export interface UseRecipeUrlStateReturn {
  initialUrlState: InitialUrlState & {
    sharedRecipe?: Combination;
    sharedCustomRecipe?: ImportedCustomRecipe['recipe'];
    isLoadingSharedRecipe?: boolean;
    sharedRecipeError?: string;
    hasSharedRecipe?: boolean;
    hasSharedCustomRecipe?: boolean;
  };
  updateUrl: (newParams: Partial<RecipeUrlParams>) => void;
  hasUrlState: boolean;
  sharedRecipe: Combination | null;
  sharedCustomRecipe: ImportedCustomRecipe['recipe'] | null;
  isLoadingSharedRecipe: boolean;
  sharedRecipeError: string | null;
  /** Clears `sharedRecipeError`, e.g. when the user closes its banner. */
  dismissSharedRecipeError: () => void;
  hasSharedRecipe: boolean;
  hasSharedCustomRecipe: boolean;
}

/**
 * The live page state `useRecipeUrlState` mirrors into the URL: every managed
 * param is derived from this one object, so nothing else needs to write the
 * query string.
 */
export interface RecipeFilterState {
  /** Free-text search, written as `q`. */
  searchQuery: string;
  selectedFilm: Film | null;
  selectedDeveloper: Developer | null;
  dilutionFilter: string;
  isoFilter: string;
  customRecipeFilter: string;
  favoritesOnly: boolean;
  selectedRecipeId?: string | null;
  /**
   * False until the page has taken its state from the link, so that opening the
   * link's own recipe is not taken for the user opening one.
   */
  isSettled?: boolean;
}

/**
 * The single owner of the development recipes query string. It reads the
 * search the host hands it (`url.search`; on the web, the router's), validates
 * it into the state the page seeds from (`initialUrlState`), resolves shared
 * recipes, and is the only code that writes the managed params back: one
 * debounced `url.replaceSearch`, which the host must apply as a replace, so
 * a filter change never adds a history entry and no two writers can race. The
 * exception is a recipe opened from none, written at once as `url.pushSearch`.
 * It touches no browser API itself.
 *
 * `recipesByUuid` is undefined until the catalogue is here. A shared uuid waits
 * for it, unless `haveRecipesFailed` says that it is not coming; a later retry
 * that delivers it still opens the recipe.
 */
export const useRecipeUrlState = (
  url: RecipeUrlBinding,
  films: Film[],
  developers: Developer[],
  currentState: RecipeFilterState,
  recipesByUuid?: Map<string, Combination>,
  haveRecipesFailed = false
): UseRecipeUrlStateReturn => {
  const searchKey = managedSearchKey(url.search);
  const params = useMemo(() => parseManagedSearchKey(searchKey), [searchKey]);
  const isInitializedRef = useRef(false);
  // React state mirror of isInitializedRef. The ref alone can't retrigger the
  // URL-sync effect below — flipping a ref doesn't change dependencies — so a
  // lone orphaned sub-filter param (which never touches currentState) would
  // leave a stale param in the URL forever. This flag goes in that effect's
  // dependency array so it fires once after initialization even when nothing
  // in currentState changed. Setting it to `true` when it's already `true` is
  // a no-op React bails out of (Object.is comparison), so this cannot loop.
  const [isInitialized, setIsInitialized] = useState(false);
  const updateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const paramsRef = useRef(params);
  const replaceSearchRef = useRef(url.replaceSearch);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  const pushSearchRef = useRef(url.pushSearch);
  /** What the last sync wrote or had yet to write, once settled. */
  const settledParamsRef = useRef<RecipeUrlParams | null>(null);

  useEffect(() => {
    replaceSearchRef.current = url.replaceSearch;
    pushSearchRef.current = url.pushSearch;
  }, [url.replaceSearch, url.pushSearch]);

  const { decodeSharedCustomRecipe, isCustomRecipeUrl } =
    useCustomRecipeSharing();

  // Related shared-recipe state grouped into a single object so each branch of
  // the lookup effect performs exactly one consolidated state update.
  const [sharedRecipeState, setSharedRecipeState] = useState<{
    recipe: Combination | null;
    customRecipe: ImportedCustomRecipe['recipe'] | null;
    isLoading: boolean;
    error: string | null;
  }>({
    recipe: null,
    customRecipe: null,
    isLoading: false,
    error: null,
  });
  const {
    recipe: sharedRecipe,
    customRecipe: sharedCustomRecipe,
    isLoading: isLoadingSharedRecipe,
    error: sharedRecipeError,
  } = sharedRecipeState;
  const isProcessingSharedRecipeRef = useRef(false);

  const initialUrlState = useMemo<InitialUrlState>(() => {
    if (!films.length || !developers.length) {
      return {};
    }

    if (isInitializedRef.current) {
      const hasValidParams = MANAGED_QUERY_KEYS.some((key) => params[key]);
      if (!hasValidParams) {
        return {};
      }
    }

    // Invalid params are left out of `sanitized`, so they are dropped here and
    // the URL-sync effect rewrites them away. Bailing out on them instead left
    // the hook uninitialized, and it never wrote to the URL again (#371).
    const validation = validateUrlParams(params);

    const state: InitialUrlState = { fromUrl: true };

    if (validation.sanitized.film) {
      const film = slugToFilm(validation.sanitized.film, films);
      if (film) {
        state.selectedFilm = film;
      }
    }

    if (validation.sanitized.developer) {
      const developer = slugToDeveloper(
        validation.sanitized.developer,
        developers
      );
      if (developer) {
        state.selectedDeveloper = developer;
      }
    }

    // A dilution is defined relative to a developer — "1+9" means different things
    // for different developers — so it is meaningless without one. Applying it
    // anyway would leave a filter in state that has no control and does nothing.
    if (validation.sanitized.dilution && state.selectedDeveloper) {
      state.dilutionFilter = validation.sanitized.dilution;
    }

    // A numeric ISO is absolute and stands on its own. Box speed is relative to
    // the selected film, so it is only meaningful alongside one.
    if (validation.sanitized.iso) {
      if (validation.sanitized.iso !== 'boxspeed' || state.selectedFilm) {
        state.isoFilter = validation.sanitized.iso;
      }
    }

    // New params take precedence over the legacy `view`, which maps onto them
    // here and is dropped from the URL on the next write.
    if (validation.sanitized.favorites === 'true') {
      state.favoritesOnly = true;
    } else if (validation.sanitized.view === 'favorites') {
      // Legacy backward compat
      state.favoritesOnly = true;
    }

    if (validation.sanitized.recipeType) {
      state.customRecipeFilter = validation.sanitized.recipeType;
    } else if (validation.sanitized.view === 'custom') {
      // Legacy backward compat
      state.customRecipeFilter = 'only-custom';
    }

    if (validation.sanitized.recipe) {
      state.recipeId = validation.sanitized.recipe;

      if (validation.sanitized.source === 'share') {
        state.fromShare = true;
      }
    }

    return state;
  }, [params, films, developers]);

  // Mark initialized only once the derived state has committed. Writing this
  // during the memo would leak the flag from renders React replays or discards.
  // Declared before the URL-sync effect below so that effect still observes it.
  useEffect(() => {
    if (initialUrlState.fromUrl) {
      isInitializedRef.current = true;
      // eslint-disable-next-line react-doctor/no-adjust-state-on-prop-change -- this is a one-time init gate flipped after the URL-derived state commits (see comment above), not a per-change adjustment users would see go stale; it synchronizes with the external URL, a valid effect use
      setIsInitialized(true);
    }
  }, [initialUrlState]);

  const updateUrl = useCallback((newParams: Partial<RecipeUrlParams>) => {
    if (updateTimeoutRef.current) {
      clearTimeout(updateTimeoutRef.current);
      updateTimeoutRef.current = null;
    }

    updateTimeoutRef.current = setTimeout(() => {
      updateTimeoutRef.current = null;

      if (!isInitializedRef.current) {
        return;
      }

      const mergedParams: RecipeUrlParams = {
        ...paramsRef.current,
        ...newParams,
      };

      replaceSearchRef.current((prev) =>
        applyRecipeUrlParams(prev, mergedParams)
      );
    }, 300);
  }, []);

  const dismissSharedRecipeError = useCallback(() => {
    setSharedRecipeState((prev) =>
      prev.error === null ? prev : { ...prev, error: null }
    );
  }, []);

  const handleSharedRecipeLookup = useCallback(async () => {
    const validation = validateUrlParams(params);
    const recipeId = validation.sanitized.recipe;
    const isFromShare = validation.sanitized.source === 'share';

    if (!recipeId || !isFromShare) {
      // Keep any error. Once a share link is handled, the URL-sync effect
      // rewrites the URL without `recipe`/`source` (debounced), which lands
      // here. Clearing the error at that point hid the "invalid link" banner
      // a moment after it appeared. It now stays until the user dismisses it
      // or a different shared recipe is processed.
      setSharedRecipeState((prev) =>
        prev.recipe === null && prev.customRecipe === null && !prev.isLoading
          ? prev
          : {
              recipe: null,
              customRecipe: null,
              isLoading: false,
              error: prev.error,
            }
      );
      isProcessingSharedRecipeRef.current = false;
      return;
    }

    if (isProcessingSharedRecipeRef.current) {
      return;
    }

    isProcessingSharedRecipeRef.current = true;
    setSharedRecipeState((prev) => ({
      ...prev,
      isLoading: true,
      error: null,
    }));

    try {
      if (isCustomRecipeUrl(recipeId)) {
        const importedRecipe = decodeSharedCustomRecipe(recipeId);

        if (importedRecipe?.isValid) {
          setSharedRecipeState((prev) => ({
            ...prev,
            customRecipe: importedRecipe.recipe,
            recipe: null,
          }));
          updateUrl({ recipe: '' });
        } else {
          setSharedRecipeState((prev) => ({
            ...prev,
            error: 'Invalid custom recipe data',
            recipe: null,
            customRecipe: null,
          }));
        }
      } else {
        if (!recipesByUuid) {
          if (haveRecipesFailed) {
            setSharedRecipeState((prev) => ({
              ...prev,
              error: 'The shared recipe could not be loaded.',
              recipe: null,
              customRecipe: null,
            }));
          }
          return;
        }

        if (recipesByUuid.has(recipeId)) {
          setSharedRecipeState((prev) => ({
            ...prev,
            recipe: recipesByUuid.get(recipeId) ?? null,
            customRecipe: null,
          }));
          updateUrl({ recipe: '' });
        } else {
          setSharedRecipeState((prev) => ({
            ...prev,
            error: `Recipe with ID ${recipeId.substring(0, 20)}... not found`,
            recipe: null,
            customRecipe: null,
          }));
        }
      }
    } catch (error) {
      setSharedRecipeState((prev) => ({
        ...prev,
        error:
          error instanceof Error
            ? error.message
            : 'Failed to load shared recipe',
        recipe: null,
        customRecipe: null,
      }));
    } finally {
      const isWaitingForRecipes =
        !isCustomRecipeUrl(recipeId) && !recipesByUuid && !haveRecipesFailed;

      if (!isWaitingForRecipes) {
        setSharedRecipeState((prev) => ({ ...prev, isLoading: false }));
      }
      isProcessingSharedRecipeRef.current = false;
    }
  }, [
    params,
    recipesByUuid,
    haveRecipesFailed,
    isCustomRecipeUrl,
    decodeSharedCustomRecipe,
    updateUrl,
  ]);

  useEffect(() => {
    void handleSharedRecipeLookup();
  }, [handleSharedRecipeLookup]);

  // Sync current UI state → URL
  useEffect(() => {
    if (!isInitializedRef.current) {
      return;
    }

    const urlParams: RecipeUrlParams = {};

    urlParams.q = currentState.searchQuery;

    // Film & developer
    urlParams.film = currentState.selectedFilm
      ? filmToSlug(currentState.selectedFilm)
      : '';
    urlParams.developer = currentState.selectedDeveloper
      ? developerToSlug(currentState.selectedDeveloper)
      : '';

    // Filters
    urlParams.dilution = currentState.dilutionFilter || '';
    urlParams.iso = currentState.isoFilter || '';

    // The developer type filter is gone. `developerType` stays a managed key
    // so a link that still carries it has it removed on the next write. The
    // explicit undefined is what removes it, here and for `view` and `source`
    // below: `updateUrl` spreads these over the params already in the URL.
    urlParams.developerType = undefined;

    // Recipe type (only write non-default values)
    const recipeTypeFilter = customRecipeFilterSchema.safeParse(
      currentState.customRecipeFilter
    );
    urlParams.recipeType =
      recipeTypeFilter.success && recipeTypeFilter.data !== 'all'
        ? recipeTypeFilter.data
        : undefined;

    // Favorites
    urlParams.favorites = currentState.favoritesOnly ? 'true' : '';

    // Clear legacy view param (new params replace it)
    urlParams.view = undefined;

    // Selected recipe
    urlParams.recipe = currentState.selectedRecipeId || '';
    urlParams.source = undefined;

    const previous = settledParamsRef.current;
    settledParamsRef.current = currentState.isSettled ? urlParams : null;
    const push = pushSearchRef.current;
    if (push && previous && !previous.recipe && urlParams.recipe) {
      const from = { ...paramsRef.current, ...previous };
      if (updateTimeoutRef.current) {
        // Back must land on what was chosen up to now, not on what the last
        // write had got to.
        clearTimeout(updateTimeoutRef.current);
        updateTimeoutRef.current = null;
        replaceSearchRef.current((prev) => applyRecipeUrlParams(prev, from));
      }
      push((prev) => applyRecipeUrlParams(prev, { ...from, ...urlParams }));
      return;
    }
    updateUrl(urlParams);
  }, [
    currentState.searchQuery,
    currentState.selectedFilm,
    currentState.selectedDeveloper,
    currentState.dilutionFilter,
    currentState.isoFilter,
    currentState.customRecipeFilter,
    currentState.favoritesOnly,
    currentState.selectedRecipeId,
    currentState.isSettled,
    // Ensures the canonical URL is written once right after initialization,
    // even when a lone orphaned sub-filter param means none of the
    // currentState fields above ever change.
    isInitialized,
    updateUrl,
  ]);

  useEffect(() => {
    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
    };
  }, []);

  const enhancedUrlState = useMemo(() => {
    return {
      ...initialUrlState,
      sharedRecipe: sharedRecipe || undefined,
      sharedCustomRecipe: sharedCustomRecipe || undefined,
      isLoadingSharedRecipe,
      sharedRecipeError: sharedRecipeError || undefined,
      hasSharedRecipe:
        !!initialUrlState.recipeId &&
        params.source === 'share' &&
        !sharedCustomRecipe,
      hasSharedCustomRecipe:
        !!initialUrlState.recipeId &&
        params.source === 'share' &&
        !!sharedCustomRecipe,
    };
  }, [
    initialUrlState,
    sharedRecipe,
    sharedCustomRecipe,
    isLoadingSharedRecipe,
    sharedRecipeError,
    params.source,
  ]);

  const hasUrlState =
    Object.keys(initialUrlState).length > 0 ||
    !!sharedRecipe ||
    !!sharedCustomRecipe;

  return {
    initialUrlState: enhancedUrlState,
    updateUrl,
    hasUrlState,
    sharedRecipe,
    sharedCustomRecipe,
    isLoadingSharedRecipe,
    sharedRecipeError,
    dismissSharedRecipeError,
    hasSharedRecipe: enhancedUrlState.hasSharedRecipe ?? false,
    hasSharedCustomRecipe: enhancedUrlState.hasSharedCustomRecipe ?? false,
  };
};
