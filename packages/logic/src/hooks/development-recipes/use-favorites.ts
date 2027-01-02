import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FAVORITE_RECIPES_STORAGE_KEY } from '../../constants/storage-keys';
import {
  createStorageManager,
  isStringArray,
} from '../../services/local-storage';

const favoritesStorage = createStorageManager<string[]>(
  FAVORITE_RECIPES_STORAGE_KEY,
  {
    defaultValue: [],
    validate: isStringArray,
    logContext: 'useFavorites',
  }
);

/**
 * Hook for managing favorite recipe IDs stored in localStorage.
 * Provides functionality to mark recipes as favorites and check favorite status.
 *
 * @returns Object containing favorite state and management functions
 *
 * @example
 * ```typescript
 * const {
 *   favoriteIds,
 *   isFavorite,
 *   addFavorite,
 *   removeFavorite,
 *   toggleFavorite
 * } = useFavorites();
 *
 * // Check if a recipe is favorited
 * if (isFavorite(recipeId)) {
 *   console.log('This recipe is a favorite!');
 * }
 *
 * // Toggle favorite status
 * toggleFavorite(recipeId);
 * ```
 */
export const useFavorites = () => {
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // What the last load or edit left on screen, current before React re-renders,
  // so an edit never starts from the list its caller happened to render with.
  const shownIdsRef = useRef<string[]>([]);
  // Edits storage refused (full or blocked), by id: true is saved. They are
  // reapplied on every read until a write succeeds.
  const unsavedEditsRef = useRef(new Map<string, boolean>());

  /** The stored list, which another tab may have changed, plus unsaved edits. */
  const readFavorites = useCallback(() => {
    const ids = new Set(favoritesStorage.read());
    unsavedEditsRef.current.forEach((isSaved, id) => {
      if (isSaved) ids.add(id);
      else ids.delete(id);
    });
    return Array.from(ids);
  }, []);

  const showFavorites = useCallback((ids: string[]) => {
    shownIdsRef.current = ids;
    setFavoriteIds(ids);
    setError(null);
  }, []);

  const loadFavorites = useCallback(() => {
    const ids = readFavorites();
    showFavorites(ids);
    setIsInitialized(true);
    return ids;
  }, [readFavorites, showFavorites]);

  const setFavorite = useCallback(
    (id: string | number, isSaved: boolean) => {
      unsavedEditsRef.current.set(String(id), isSaved);
      const ids = readFavorites();
      if (favoritesStorage.write(ids)) unsavedEditsRef.current.clear();
      showFavorites(ids);
    },
    [readFavorites, showFavorites]
  );

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const isFavorite = useCallback(
    (id?: string | number | null): boolean => {
      if (id === undefined || id === null) return false;
      const key = String(id);
      return favoriteIds.includes(key);
    },
    [favoriteIds]
  );

  const addFavorite = useCallback(
    (id: string | number) => setFavorite(id, true),
    [setFavorite]
  );

  const removeFavorite = useCallback(
    (id: string | number) => setFavorite(id, false),
    [setFavorite]
  );

  // The direction comes from the list on screen, not from storage: pressing
  // Save on a recipe another tab has already saved must not unsave it.
  const toggleFavorite = useCallback(
    (id: string | number) =>
      setFavorite(id, !shownIdsRef.current.includes(String(id))),
    [setFavorite]
  );

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  return {
    favoriteIds,
    favoriteSet,
    isFavorite,
    addFavorite,
    removeFavorite,
    toggleFavorite,
    reload: loadFavorites,
    isInitialized,
    error,
  };
};
