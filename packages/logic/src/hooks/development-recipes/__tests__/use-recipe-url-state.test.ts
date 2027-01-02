import type { Combination, Developer, Film } from '@dorkroom/api';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useMemo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  RecipeUrlBinding,
  RecipeUrlSearch,
} from '../../../types/development-recipes-url';
import {
  applyRecipeUrlParams,
  readRecipeUrlSearchQuery,
  type RecipeFilterState,
  slugToFilm,
  useRecipeUrlState,
  validateUrlParams,
} from '../use-recipe-url-state';

/**
 * The hook touches no browser API: it reads the search its host hands it and
 * writes through the host's `replaceSearch`. This stand-in host holds the
 * current URL in `mockLocation` and records each write in `mockReplaceState`
 * as the URL it would produce, `(state, '', url)`, like `history.replaceState`.
 * A write does not move `mockLocation`, so each test controls what the hook
 * reads.
 */
const mockReplaceState = vi.fn();
const mockLocation = {
  pathname: '/development',
  search: '',
  hash: '',
};

const parseSearch = (search: string): RecipeUrlSearch =>
  Object.fromEntries(new URLSearchParams(search));

const replaceSearch: RecipeUrlBinding['replaceSearch'] = (update) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(
    update(parseSearch(mockLocation.search))
  )) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  mockReplaceState(
    null,
    '',
    `${mockLocation.pathname}${query ? `?${query}` : ''}${mockLocation.hash}`
  );
};

/** The host binding, re-read from `mockLocation` on every render. */
function useTestUrl(): RecipeUrlBinding {
  const searchString = mockLocation.search;
  return useMemo(
    () => ({ search: parseSearch(searchString), replaceSearch }),
    [searchString]
  );
}

describe('useRecipeUrlState', () => {
  const mockFilms: Film[] = [
    {
      id: 1,
      uuid: 'f1',
      slug: 'hp5',
      name: 'HP5',
      brand: 'Ilford',
      isoSpeed: 400,
      colorType: 'bw',
      grainStructure: 'classic',
      description: 'Classic film',
      manufacturerNotes: [],
      reciprocityFailure: null,
      discontinued: false,
      staticImageUrl: null,
      imageCredit: null,
      imageSourceUrl: null,
      aliases: [],
      baseFilmSlug: null,
      dateAdded: '2023-01-01',
      createdAt: '2023-01-01',
      updatedAt: '2023-01-01',
    },
  ];
  const mockDevelopers: Developer[] = [
    {
      id: 1,
      uuid: 'd1',
      slug: 'dd-x',
      name: 'DD-X',
      manufacturer: 'Ilford',
      type: 'liquid',
      description: 'Standard dev',
      filmOrPaper: true,
      dilutions: [],
      mixingInstructions: null,
      storageRequirements: null,
      safetyNotes: null,
      imageCredit: null,
      imageSourceUrl: null,
      notes: null,
      createdAt: '2023-01-01',
      updatedAt: '2023-01-01',
    },
  ];
  /** Props for the hook's async film/developer data, which arrives after mount. */
  interface RecipeDataProps {
    films: Film[];
    developers: Developer[];
  }
  /** What the hook is told about the recipe catalogue. */
  interface CatalogueProps {
    recipes: Map<string, Combination> | undefined;
    hasFailed: boolean;
  }
  const noRecipeData: RecipeDataProps = { films: [], developers: [] };
  const mockCurrentState: RecipeFilterState = {
    searchQuery: '',
    selectedFilm: null,
    selectedDeveloper: null,
    dilutionFilter: '',
    isoFilter: '',
    favoritesOnly: false,
    customRecipeFilter: '',
  };

  beforeEach(() => {
    mockLocation.search = '';
    mockReplaceState.mockClear();
    vi.clearAllMocks();
  });

  it.each([
    ['listed first', false],
    ['listed last', true],
  ])('reads a slug as the film that owns it, %s', (_name, isLast) => {
    const owner = mockFilms[0];
    const claimant = {
      ...owner,
      slug: 'other',
      aliases: [
        { slug: 'hp5', name: 'HP5' },
        { slug: 'old-other', name: 'Old Other' },
      ],
    };
    const films = isLast ? [claimant, owner] : [owner, claimant];
    expect(slugToFilm('hp5', films)).toBe(owner);
    expect(slugToFilm('old-other', films)).toBe(claimant);
    expect(slugToFilm('unknown', films)).toBeNull();
  });

  it('should handle "view" parameter for favorites', () => {
    mockLocation.search = '?view=favorites';

    const { result } = renderHook(() =>
      useRecipeUrlState(
        useTestUrl(),
        mockFilms,
        mockDevelopers,
        mockCurrentState
      )
    );

    expect(result.current.initialUrlState.favoritesOnly).toBe(true);
    expect(result.current.initialUrlState).not.toHaveProperty('view');
  });

  it('should handle "view" parameter for custom recipes', () => {
    mockLocation.search = '?view=custom';

    const { result } = renderHook(() =>
      useRecipeUrlState(
        useTestUrl(),
        mockFilms,
        mockDevelopers,
        mockCurrentState
      )
    );

    expect(result.current.initialUrlState.customRecipeFilter).toBe(
      'only-custom'
    );
    expect(result.current.initialUrlState).not.toHaveProperty('view');
  });

  it.each(['favorites', 'custom'])(
    'removes a legacy view=%s from the URL on the next write',
    (view) => {
      vi.useFakeTimers();
      mockLocation.search = `?view=${view}`;

      renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      act(() => {
        vi.runAllTimers();
      });

      expect(mockReplaceState).toHaveBeenCalled();
      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      expect(lastCall[2]).not.toContain('view');

      vi.useRealTimers();
    }
  );

  it('should update URL when favoritesOnly state changes', () => {
    vi.useFakeTimers();
    const { rerender } = renderHook(
      ({ currentState }) =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          currentState
        ),
      {
        initialProps: { currentState: mockCurrentState },
      }
    );

    // Simulate enabling favorites only
    rerender({
      currentState: {
        ...mockCurrentState,
        favoritesOnly: true,
      },
    });

    // Wait for debounce
    act(() => {
      vi.advanceTimersByTime(300);
    });

    // Check if replaceState was called
    expect(mockReplaceState).toHaveBeenCalled();
    const lastCall =
      mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
    expect(lastCall[2]).toContain('favorites=true');

    vi.useRealTimers();
  });

  it('should correctly sync recipeType=only-custom to URL', () => {
    vi.useFakeTimers();

    const { rerender } = renderHook(
      ({ currentState }) =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          currentState
        ),
      {
        initialProps: { currentState: mockCurrentState },
      }
    );

    // Update state to custom
    rerender({
      currentState: {
        ...mockCurrentState,
        customRecipeFilter: 'only-custom',
      },
    });

    act(() => {
      vi.runAllTimers();
    });

    // Check if replaceState was called with recipeType=only-custom
    const lastCall =
      mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
    expect(lastCall[2]).toContain('recipeType=only-custom');

    vi.useRealTimers();
  });

  describe('validateUrlParams slug validation', () => {
    // Tested on the exported validator: none of these slugs exist in
    // mockFilms, so going through the hook would yield `undefined` whether or
    // not validation ran.
    it.each([
      ['an over-long slug', 'a'.repeat(101), 'Film slug too long'],
      ['markup', '<script>alert("xss")</script>', 'Invalid film slug format'],
      ['special characters', 'test@#$%film', 'Invalid film slug format'],
      ['uppercase letters', 'HP5', 'Invalid film slug format'],
    ])('rejects %s', (_name, film, error) => {
      const result = validateUrlParams({ film });
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual([error]);
      expect(result.sanitized.film).toBeUndefined();
    });

    it('applies the same rules to developer slugs', () => {
      expect(validateUrlParams({ developer: 'a'.repeat(101) }).errors).toEqual([
        'Developer slug too long',
      ]);
      expect(validateUrlParams({ developer: 'DD-X' }).errors).toEqual([
        'Invalid developer slug format',
      ]);
    });

    it('accepts a slug at the length limit', () => {
      const film = 'a'.repeat(100);
      const result = validateUrlParams({ film });
      expect(result.isValid).toBe(true);
      expect(result.sanitized.film).toBe(film);
    });
  });

  describe('error scenarios and edge cases', () => {
    it('should handle invalid film slug gracefully', () => {
      mockLocation.search = '?film=invalid-film-slug-123';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.selectedFilm).toBeUndefined();
    });

    it('should handle invalid developer slug gracefully', () => {
      mockLocation.search = '?developer=invalid-developer-slug-456';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.selectedDeveloper).toBeUndefined();
    });

    it('should handle ISO value out of range (too low)', () => {
      mockLocation.search = '?iso=1';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.isoFilter).toBeUndefined();
    });

    it('should handle ISO value out of range (too high)', () => {
      mockLocation.search = '?iso=999999';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.isoFilter).toBeUndefined();
    });

    it('should handle non-numeric ISO value', () => {
      mockLocation.search = '?iso=not-a-number';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.isoFilter).toBeUndefined();
    });

    it('should handle invalid dilution format', () => {
      mockLocation.search = '?dilution=invalid-format';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.dilutionFilter).toBeUndefined();
    });

    it('should handle valid dilution format: stock', () => {
      // A developer is included because dilution is developer-relative and is
      // ignored without one (see 'orphaned sub-filter params' below) — this
      // test is about the format regex accepting "stock", not that guard.
      mockLocation.search = '?developer=dd-x&dilution=stock';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.dilutionFilter).toBe('stock');
    });

    it('should handle valid dilution format: 1:1', () => {
      mockLocation.search = '?developer=dd-x&dilution=1:1';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.dilutionFilter).toBe('1:1');
    });

    it('should handle valid dilution format: 1+1', () => {
      // URL encode + as %2B since + is decoded as space in URLs
      mockLocation.search = '?developer=dd-x&dilution=1%2B1';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.dilutionFilter).toBe('1+1');
    });

    it('should handle valid dilution format: 100', () => {
      mockLocation.search = '?developer=dd-x&dilution=100';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.dilutionFilter).toBe('100');
    });

    it('should handle invalid recipe ID format', () => {
      mockLocation.search = '?recipe=abc';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.recipeId).toBeUndefined();
    });

    it('should handle valid UUID recipe ID', () => {
      const validUuid = '550e8400-e29b-41d4-a716-446655440000';
      mockLocation.search = `?recipe=${validUuid}&source=share`;

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.recipeId).toBe(validUuid);
    });

    // `fromShare` tells a link somebody handed over apart from the canonical
    // URL of a recipe you opened yourself.
    it('should mark a source=share URL as coming from a share', () => {
      const validUuid = '550e8400-e29b-41d4-a716-446655440000';
      mockLocation.search = `?recipe=${validUuid}&source=share`;

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.fromShare).toBe(true);
    });

    it('should not mark a bookmarked recipe URL as coming from a share', () => {
      const validUuid = '550e8400-e29b-41d4-a716-446655440000';
      mockLocation.search = `?recipe=${validUuid}`;

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.fromShare).toBeUndefined();
    });

    it('should handle encoded custom recipe ID', () => {
      // Suppress expected console.error from invalid base64 decode attempt
      const errorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      const encodedRecipe = 'a'.repeat(100); // Long base64-like string
      mockLocation.search = `?recipe=${encodedRecipe}&source=share`;

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.recipeId).toBe(encodedRecipe);

      errorSpy.mockRestore();
    });

    // Regression for #323: an out-of-range shared recipe must surface as an
    // invalid link, not decode as valid and crash the page during render.
    it('reports an out-of-range shared custom recipe as invalid', async () => {
      const errorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      const outOfRange = {
        name: 'x',
        filmId: 'a',
        developerId: 'b',
        temperatureF: 250,
        timeMinutes: 8,
        shootingIso: 400,
        pushPull: 0,
        isCustomFilm: false,
        isCustomDeveloper: false,
        isPublic: false,
      };
      const encodedRecipe = Buffer.from(JSON.stringify(outOfRange), 'utf8')
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      mockLocation.search = `?recipe=${encodedRecipe}&source=share`;

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      await waitFor(() => {
        expect(result.current.sharedRecipeError).toBe(
          'Invalid custom recipe data'
        );
      });
      expect(result.current.sharedCustomRecipe).toBeNull();
      expect(result.current.isLoadingSharedRecipe).toBe(false);

      errorSpy.mockRestore();
    });

    // Regression for #323: the URL-sync effect drops `?recipe=` 300ms after
    // init, which re-ran the lookup and wiped the error, so the banner
    // vanished almost as soon as it appeared.
    describe('shared recipe outcome after URL cleanup', () => {
      const validShare = {
        name: 'Shared',
        filmId: 'f1',
        developerId: 'd1',
        temperatureF: 68,
        timeMinutes: 8,
        shootingIso: 400,
        pushPull: 0,
        isCustomFilm: false,
        isCustomDeveloper: false,
        isPublic: false,
      };
      const encodeShare = (recipe: typeof validShare): string =>
        Buffer.from(JSON.stringify(recipe), 'utf8')
          .toString('base64')
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');

      let errorSpy: ReturnType<typeof vi.spyOn>;

      beforeEach(() => {
        vi.useFakeTimers();
        errorSpy = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        // Make the mocked replaceState actually move the URL, as the browser does.
        mockReplaceState.mockImplementation(
          (...args: Parameters<History['replaceState']>) => {
            mockLocation.search = new URL(
              String(args[2]),
              'http://localhost'
            ).search;
          }
        );
      });

      afterEach(() => {
        mockReplaceState.mockReset();
        errorSpy.mockRestore();
        vi.useRealTimers();
      });

      const renderAndSettle = async () => {
        const hook = renderHook(() =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            mockCurrentState
          )
        );
        // Let the lookup run, then the debounced URL write, then the re-run.
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1000);
        });
        return hook;
      };

      it('keeps the invalid-link error after the recipe param is cleaned up', async () => {
        mockLocation.search = `?recipe=${encodeShare({ ...validShare, temperatureF: 250 })}&source=share`;

        const { result } = await renderAndSettle();

        expect(mockLocation.search).not.toContain('recipe=');
        expect(result.current.sharedRecipeError).toBe(
          'Invalid custom recipe data'
        );
        expect(result.current.isLoadingSharedRecipe).toBe(false);
      });

      it('clears the error when dismissed', async () => {
        mockLocation.search = `?recipe=${encodeShare({ ...validShare, pushPull: 9 })}&source=share`;

        const { result } = await renderAndSettle();
        expect(result.current.sharedRecipeError).not.toBeNull();

        act(() => {
          result.current.dismissSharedRecipeError();
        });

        expect(result.current.sharedRecipeError).toBeNull();
      });

      it('still loads a valid shared recipe and cleans up the param', async () => {
        mockLocation.search = `?recipe=${encodeShare(validShare)}&source=share`;

        const hook = renderHook(() =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            mockCurrentState
          )
        );
        await act(async () => {
          await vi.advanceTimersByTimeAsync(0);
        });

        expect(hook.result.current.sharedCustomRecipe?.name).toBe('Shared');
        expect(hook.result.current.sharedRecipeError).toBeNull();

        await act(async () => {
          await vi.advanceTimersByTimeAsync(1000);
        });

        expect(mockLocation.search).not.toContain('recipe=');
        expect(hook.result.current.sharedRecipeError).toBeNull();
      });
    });

    it('should handle invalid view parameter', () => {
      mockLocation.search = '?view=invalid-view';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState).not.toHaveProperty('view');
    });

    it('should handle empty film list', () => {
      mockLocation.search = '?film=hp5';

      const { result } = renderHook(() =>
        useRecipeUrlState(useTestUrl(), [], mockDevelopers, mockCurrentState)
      );

      // When lists are empty, initial URL state will have shared recipe fields but no selections
      expect(result.current.initialUrlState.selectedFilm).toBeUndefined();
    });

    it('should handle empty developer list', () => {
      mockLocation.search = '?developer=dd-x';

      const { result } = renderHook(() =>
        useRecipeUrlState(useTestUrl(), mockFilms, [], mockCurrentState)
      );

      // When lists are empty, initial URL state will have shared recipe fields but no selections
      expect(result.current.initialUrlState.selectedDeveloper).toBeUndefined();
    });

    it('should handle multiple invalid parameters at once', () => {
      mockLocation.search =
        '?film=invalid&developer=invalid&iso=abc&dilution=bad&view=wrong';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.selectedFilm).toBeUndefined();
      expect(result.current.initialUrlState.selectedDeveloper).toBeUndefined();
      expect(result.current.initialUrlState.isoFilter).toBeUndefined();
      expect(result.current.initialUrlState.dilutionFilter).toBeUndefined();
      expect(result.current.initialUrlState).not.toHaveProperty('view');
    });

    it('should handle mix of valid and invalid parameters', () => {
      mockLocation.search = '?film=hp5&developer=invalid&iso=400';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.selectedFilm?.slug).toBe('hp5');
      expect(result.current.initialUrlState.selectedDeveloper).toBeUndefined();
      expect(result.current.initialUrlState.isoFilter).toBe('400');
    });

    it('should handle rapid URL updates without race conditions', () => {
      vi.useFakeTimers();

      const { rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            currentState
          ),
        {
          initialProps: { currentState: mockCurrentState },
        }
      );

      // Simulate rapid state changes
      rerender({
        currentState: { ...mockCurrentState, isoFilter: '100' },
      });

      rerender({
        currentState: { ...mockCurrentState, isoFilter: '200' },
      });

      rerender({
        currentState: { ...mockCurrentState, isoFilter: '400' },
      });

      // Advance timers to process debounced updates
      act(() => {
        vi.runAllTimers();
      });

      // The three changes collapse into one debounced write with the last value
      expect(mockReplaceState).toHaveBeenCalledTimes(1);
      expect(mockReplaceState.mock.calls[0][2]).toContain('iso=400');

      vi.useRealTimers();
    });

    it('should clean up debounce timeout on unmount', () => {
      vi.useFakeTimers();

      const { unmount, rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            currentState
          ),
        {
          initialProps: { currentState: mockCurrentState },
        }
      );

      rerender({
        currentState: { ...mockCurrentState, isoFilter: '400' },
      });

      // Unmount before timeout fires
      unmount();

      // The pending write was cancelled, not just ignored
      act(() => {
        vi.runAllTimers();
      });

      expect(mockReplaceState).not.toHaveBeenCalled();

      vi.useRealTimers();
    });

    const otherRecipe: Combination = {
      id: 1,
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      name: 'HP5 in DD-X',
      filmStockId: 'f1',
      filmSlug: 'hp5',
      developerId: 'd1',
      developerSlug: 'dd-x',
      shootingIso: 400,
      dilutionId: null,
      customDilution: '1+4',
      temperatureC: 20,
      temperatureF: 68,
      timeMinutes: 9,
      agitationMethod: 'inversion',
      agitationSchedule: null,
      pushPull: null,
      tags: null,
      notes: null,
      infoSource: null,
      createdAt: '2023-01-01',
      updatedAt: '2023-01-01',
    };

    it('should handle shared recipe error state', async () => {
      // A different recipe ID, so the requested one won't be found
      const mockRecipesByUuid = new Map([[otherRecipe.uuid, otherRecipe]]);
      const recipeId = '550e8400-e29b-41d4-a716-446655440000';
      mockLocation.search = `?recipe=${recipeId}&source=share&film=hp5&developer=dd-x`;

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState,
          mockRecipesByUuid
        )
      );

      // Wait for async lookup to complete and error to be set
      await waitFor(
        () => {
          expect(result.current.isLoadingSharedRecipe).toBe(false);
          expect(result.current.sharedRecipeError).toContain('not found');
        },
        { timeout: 2000 }
      );
    });

    it('stops waiting when the catalogue fails, and a retry opens the recipe (#708)', () => {
      const recipe: Combination = {
        ...otherRecipe,
        uuid: '550e8400-e29b-41d4-a716-446655440000',
      };
      mockLocation.search = `?recipe=${recipe.uuid}&source=share`;
      const waiting: CatalogueProps = { recipes: undefined, hasFailed: false };

      const { result, rerender } = renderHook(
        ({ recipes, hasFailed }) =>
          useRecipeUrlState(
            useTestUrl(),
            [],
            [],
            mockCurrentState,
            recipes,
            hasFailed
          ),
        { initialProps: waiting }
      );
      expect(result.current.isLoadingSharedRecipe).toBe(true);
      expect(result.current.sharedRecipeError).toBeNull();

      rerender({ recipes: undefined, hasFailed: true });
      expect(result.current.isLoadingSharedRecipe).toBe(false);
      expect(result.current.sharedRecipeError).toBe(
        'The shared recipe could not be loaded.'
      );

      rerender(waiting);
      expect(result.current.isLoadingSharedRecipe).toBe(true);
      expect(result.current.sharedRecipeError).toBeNull();

      rerender({
        recipes: new Map([[recipe.uuid, recipe]]),
        hasFailed: false,
      });
      expect(result.current.isLoadingSharedRecipe).toBe(false);
      expect(result.current.sharedRecipeError).toBeNull();
      expect(result.current.sharedRecipe).toBe(recipe);
    });

    it('reads a shared uuid as unknown when the catalogue is empty', () => {
      mockLocation.search =
        '?recipe=550e8400-e29b-41d4-a716-446655440000&source=share';
      const emptyCatalogue = new Map<string, Combination>();

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          [],
          [],
          mockCurrentState,
          emptyCatalogue
        )
      );

      expect(result.current.isLoadingSharedRecipe).toBe(false);
      expect(result.current.sharedRecipeError).toContain('not found');
    });

    it('should handle source parameter without recipe parameter', () => {
      mockLocation.search = '?source=share&film=hp5';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.hasSharedRecipe).toBe(false);
      expect(result.current.sharedRecipe).toBeNull();
    });
  });

  describe('URL state synchronization edge cases', () => {
    it('should clear URL parameters when state is reset', () => {
      vi.useFakeTimers();
      // Seed the params so there is something in the URL to clear
      mockLocation.search = '?film=hp5&iso=400';

      // Annotated, not asserted: renderHook infers its prop type from this first
      // value, and an un-annotated `selectedFilm` would narrow to the film
      // literal and reject the `null` the reset rerender passes below.
      const initialState: RecipeFilterState = {
        ...mockCurrentState,
        selectedFilm: mockFilms[0],
        isoFilter: '400',
      };

      const { rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            currentState
          ),
        { initialProps: { currentState: initialState } }
      );

      // Reset state
      rerender({
        currentState: {
          ...mockCurrentState,
          selectedFilm: null,
          isoFilter: '',
        },
      });

      act(() => {
        vi.runAllTimers();
      });

      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      expect(mockReplaceState).toHaveBeenCalled();
      expect(lastCall[2]).not.toContain('film=');
      expect(lastCall[2]).not.toContain('iso=');

      vi.useRealTimers();
    });

    it('should remove ISO parameter from URL when cleared', () => {
      vi.useFakeTimers();
      // Seed the param so there is something in the URL to remove
      mockLocation.search = '?iso=400';

      const { rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            currentState
          ),
        {
          initialProps: {
            currentState: {
              ...mockCurrentState,
              isoFilter: '400',
            },
          },
        }
      );

      // Clear ISO filter
      rerender({
        currentState: {
          ...mockCurrentState,
          isoFilter: '',
        },
      });

      act(() => {
        vi.runAllTimers();
      });

      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      expect(mockReplaceState).toHaveBeenCalled();
      // URL should NOT contain 'iso=' at all, not even with an empty value
      expect(lastCall[2]).not.toContain('iso=');

      vi.useRealTimers();
    });

    it('should remove dilution parameter from URL when cleared', () => {
      vi.useFakeTimers();
      // Seed the param so there is something in the URL to remove
      mockLocation.search = '?developer=dd-x&dilution=1:1';

      const { rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            currentState
          ),
        {
          initialProps: {
            currentState: {
              ...mockCurrentState,
              dilutionFilter: '1:1',
            },
          },
        }
      );

      // Clear dilution filter
      rerender({
        currentState: {
          ...mockCurrentState,
          dilutionFilter: '',
        },
      });

      act(() => {
        vi.runAllTimers();
      });

      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      // URL should NOT contain 'dilution=' at all
      expect(lastCall[2]).not.toContain('dilution=');

      vi.useRealTimers();
    });

    it('should properly set ISO parameter as string in URL', () => {
      vi.useFakeTimers();

      const { rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            currentState
          ),
        {
          initialProps: { currentState: mockCurrentState },
        }
      );

      // Set ISO filter (even though it's a number, it should be stringified)
      rerender({
        currentState: {
          ...mockCurrentState,
          isoFilter: '800',
        },
      });

      act(() => {
        vi.runAllTimers();
      });

      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      expect(lastCall[2]).toContain('iso=800');

      vi.useRealTimers();
    });
  });

  describe('orphaned sub-filter params', () => {
    it('ignores box speed with no film in the URL', () => {
      mockLocation.search = '?iso=boxspeed';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      // Box speed is relative to a film; on its own it cannot mean anything, so
      // it must not land in state where it would be invisible and inert.
      expect(result.current.initialUrlState.isoFilter).toBeUndefined();
    });

    it('keeps a numeric ISO with no film in the URL', () => {
      mockLocation.search = '?iso=400';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.isoFilter).toBe('400');
    });

    it('canonicalizes a numeric-prefixed ISO to the parsed integer instead of storing the raw string', () => {
      mockLocation.search = '?iso=400abc';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      // parseInt('400abc', 10) === 400, which is in range, so the value must
      // be accepted — but it must be normalised to '400', not stored as the
      // raw 'iso=400abc' string, which the equality filter would never match.
      expect(result.current.initialUrlState.isoFilter).toBe('400');
    });

    it('ignores a dilution with no developer in the URL', () => {
      mockLocation.search = '?dilution=1%2B9';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.dilutionFilter).toBeUndefined();
    });

    it('ignores developerType and removes it from the URL', () => {
      // The developer type filter is gone, but old links still carry the
      // param. It applies nothing and is stripped on the next write, with
      // the other params of the link kept.
      vi.useFakeTimers();
      mockLocation.search = '?developer=dd-x&developerType=powder';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState).not.toHaveProperty(
        'developerTypeFilter'
      );
      expect(result.current.initialUrlState.selectedDeveloper?.slug).toBe(
        'dd-x'
      );

      act(() => {
        vi.runAllTimers();
      });

      expect(mockReplaceState).toHaveBeenCalled();
      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      expect(lastCall[2]).not.toContain('developerType');

      vi.useRealTimers();
    });

    it('removes a lone developerType from the URL, whatever its value', () => {
      vi.useFakeTimers();
      mockLocation.search = '?developerType=powder';

      renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      act(() => {
        vi.runAllTimers();
      });

      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      expect(lastCall[2]).not.toContain('developerType');

      vi.useRealTimers();
    });

    it('strips a lone orphaned iso=boxspeed param from the URL once film/developer data arrives', () => {
      // Films/developers load asynchronously in the real app: the hook first
      // mounts with empty lists (initialUrlState stays {}, so the hook never
      // initializes), then re-renders once the lists arrive. currentState
      // itself never changes across this transition, because the orphan iso
      // param never gets applied to it — so a fix that only re-syncs the URL
      // when currentState.* changes would miss this entirely.
      vi.useFakeTimers();
      mockLocation.search = '?iso=boxspeed';

      const { rerender } = renderHook(
        ({ films, developers }) =>
          useRecipeUrlState(useTestUrl(), films, developers, mockCurrentState),
        { initialProps: noRecipeData }
      );

      rerender({ films: mockFilms, developers: mockDevelopers });

      act(() => {
        vi.runAllTimers();
      });

      // The orphan param is never applied to state, so nothing else would ever
      // trigger a URL rewrite — the canonical URL must still be written once
      // after initialization so the stale param doesn't linger.
      expect(mockReplaceState).toHaveBeenCalled();
      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      expect(lastCall[2]).not.toContain('iso');

      vi.useRealTimers();
    });

    it('strips a lone orphaned dilution param from the URL once film/developer data arrives', () => {
      vi.useFakeTimers();
      mockLocation.search = '?dilution=1%2B9';

      const { rerender } = renderHook(
        ({ films, developers }) =>
          useRecipeUrlState(useTestUrl(), films, developers, mockCurrentState),
        { initialProps: noRecipeData }
      );

      rerender({ films: mockFilms, developers: mockDevelopers });

      act(() => {
        vi.runAllTimers();
      });

      expect(mockReplaceState).toHaveBeenCalled();
      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      expect(lastCall[2]).not.toContain('dilution');

      vi.useRealTimers();
    });
  });
  describe('invalid initial params (#371)', () => {
    it('drops an invalid param and keeps the valid ones', () => {
      mockLocation.search = '?film=hp5&iso=1';

      const { result } = renderHook(() =>
        useRecipeUrlState(
          useTestUrl(),
          mockFilms,
          mockDevelopers,
          mockCurrentState
        )
      );

      expect(result.current.initialUrlState.fromUrl).toBe(true);
      expect(result.current.initialUrlState.selectedFilm?.slug).toBe('hp5');
      expect(result.current.initialUrlState.isoFilter).toBeUndefined();
    });

    it.each([
      ['?iso=1', 'iso'],
      ['?dilution=1:2:3', 'dilution'],
    ])('keeps writing filter changes to the URL after %s', (search, key) => {
      vi.useFakeTimers();
      mockLocation.search = search;

      const { rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            currentState
          ),
        { initialProps: { currentState: mockCurrentState } }
      );

      act(() => {
        vi.runAllTimers();
      });
      mockReplaceState.mockClear();

      rerender({
        currentState: { ...mockCurrentState, selectedFilm: mockFilms[0] },
      });
      act(() => {
        vi.runAllTimers();
      });

      expect(mockReplaceState).toHaveBeenCalled();
      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      expect(lastCall[2]).toContain('film=hp5');
      expect(lastCall[2]).not.toContain(`${key}=`);

      vi.useRealTimers();
    });
  });

  // `q` used to be written by a second, page-level debounced writer racing
  // this hook on the same history entry (#288). It is a managed param now.
  describe('free-text search (q)', () => {
    it('reads q for the mount-time seed', () => {
      mockLocation.search = '?q=hp5%20dd-x&film=hp5';
      expect(readRecipeUrlSearchQuery(parseSearch(mockLocation.search))).toBe(
        'hp5 dd-x'
      );

      mockLocation.search = '?film=hp5';
      expect(readRecipeUrlSearchQuery(parseSearch(mockLocation.search))).toBe(
        ''
      );
    });

    it('writes q together with the filters in a single replaceState', () => {
      vi.useFakeTimers();
      const { rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            currentState
          ),
        { initialProps: { currentState: mockCurrentState } }
      );
      act(() => {
        vi.runAllTimers();
      });
      mockReplaceState.mockClear();

      rerender({
        currentState: {
          ...mockCurrentState,
          searchQuery: 'rodinal',
          favoritesOnly: true,
        },
      });
      act(() => {
        vi.runAllTimers();
      });

      expect(mockReplaceState).toHaveBeenCalledTimes(1);
      const url = new URL(mockReplaceState.mock.calls[0][2], 'https://x.test');
      expect(url.searchParams.get('q')).toBe('rodinal');
      expect(url.searchParams.get('favorites')).toBe('true');

      vi.useRealTimers();
    });

    it('drops q once the search is cleared, keeping unmanaged params', () => {
      vi.useFakeTimers();
      mockLocation.search = '?q=rodinal&utm_source=forum';
      const { rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(
            useTestUrl(),
            mockFilms,
            mockDevelopers,
            currentState
          ),
        {
          initialProps: {
            currentState: { ...mockCurrentState, searchQuery: 'rodinal' },
          },
        }
      );
      act(() => {
        vi.runAllTimers();
      });

      rerender({ currentState: { ...mockCurrentState, searchQuery: '' } });
      act(() => {
        vi.runAllTimers();
      });

      const lastCall =
        mockReplaceState.mock.calls[mockReplaceState.mock.calls.length - 1];
      const url = new URL(lastCall[2], 'https://x.test');
      expect(url.searchParams.has('q')).toBe(false);
      expect(url.searchParams.get('utm_source')).toBe('forum');

      vi.useRealTimers();
    });
  });

  // The router seam: the hook hands the host an updater, never a URL.
  describe('host binding', () => {
    it('writes through replaceSearch, applied to the search at write time', () => {
      vi.useFakeTimers();
      const replace = vi.fn<RecipeUrlBinding['replaceSearch']>();
      const binding: RecipeUrlBinding = {
        search: { film: 'hp5' },
        replaceSearch: replace,
      };
      const { rerender } = renderHook(
        ({ currentState }) =>
          useRecipeUrlState(binding, mockFilms, mockDevelopers, currentState),
        { initialProps: { currentState: mockCurrentState } }
      );
      act(() => {
        vi.runAllTimers();
      });
      replace.mockClear();

      rerender({
        currentState: { ...mockCurrentState, searchQuery: 'rodinal' },
      });
      act(() => {
        vi.runAllTimers();
      });

      expect(replace).toHaveBeenCalledTimes(1);
      const update = replace.mock.calls[0]?.[0];
      // A param another writer added since the hook last read the URL survives.
      expect(update?.({ film: 'hp5', utm_source: 'forum' })).toEqual({
        utm_source: 'forum',
        q: 'rodinal',
      });

      vi.useRealTimers();
    });

    it('re-derives its state when the host hands it a new search', () => {
      const HP5_SEARCH: RecipeUrlSearch = { film: 'hp5' };
      const { result, rerender } = renderHook(
        ({ search }) =>
          useRecipeUrlState(
            { search, replaceSearch: vi.fn() },
            mockFilms,
            mockDevelopers,
            mockCurrentState
          ),
        { initialProps: { search: HP5_SEARCH } }
      );
      expect(result.current.initialUrlState.selectedFilm?.slug).toBe('hp5');
      const before = result.current.initialUrlState;

      // A new object with the same managed params is not a change.
      rerender({ search: { film: 'hp5', utm_source: 'forum' } });
      expect(result.current.initialUrlState).toBe(before);

      rerender({ search: { developer: 'dd-x' } });
      expect(result.current.initialUrlState.selectedFilm).toBeUndefined();
      expect(result.current.initialUrlState.selectedDeveloper?.slug).toBe(
        'dd-x'
      );
    });
  });

  describe('applyRecipeUrlParams', () => {
    it('keeps unmanaged params in place and appends managed ones in canonical order', () => {
      expect(
        Object.keys(
          applyRecipeUrlParams(
            { q: 'tri-x', utm_source: 'forum', film: 'hp5' },
            { film: 'hp5', q: 'tri-x', developer: '' }
          )
        )
      ).toEqual(['utm_source', 'q', 'film']);
    });

    it('drops managed params the write leaves empty', () => {
      expect(
        applyRecipeUrlParams(
          { film: 'hp5', recipe: 'abc', source: 'share' },
          { film: 'hp5', recipe: '', source: undefined }
        )
      ).toEqual({ film: 'hp5' });
    });
  });
});
