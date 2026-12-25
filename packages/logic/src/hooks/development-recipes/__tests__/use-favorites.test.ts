import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { FAVORITE_RECIPES_STORAGE_KEY } from '../../../constants/storage-keys';
import { useFavorites } from '../use-favorites';

const stored = (): string[] =>
  z
    .array(z.string())
    .parse(
      JSON.parse(localStorage.getItem(FAVORITE_RECIPES_STORAGE_KEY) ?? '[]')
    );
const store = (ids: string[]) =>
  localStorage.setItem(FAVORITE_RECIPES_STORAGE_KEY, JSON.stringify(ids));

describe('useFavorites', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('keeps both of two toggles made from the same render (#708)', () => {
    const { result } = renderHook(() => useFavorites());
    const { toggleFavorite } = result.current;

    act(() => toggleFavorite('A'));
    act(() => toggleFavorite('B'));

    expect(result.current.favoriteIds).toEqual(['A', 'B']);
    expect(stored()).toEqual(['A', 'B']);
  });

  it('undoes a save when the same recipe is toggled twice from one render', () => {
    const { result } = renderHook(() => useFavorites());
    const { toggleFavorite } = result.current;

    act(() => {
      toggleFavorite('A');
      toggleFavorite('A');
    });

    expect(result.current.favoriteIds).toEqual([]);
    expect(stored()).toEqual([]);
  });

  it('keeps what another tab saved since this one loaded', () => {
    store(['A']);
    const { result } = renderHook(() => useFavorites());
    store(['A', 'other-tab']);

    act(() => result.current.toggleFavorite('B'));

    expect(stored()).toEqual(['A', 'other-tab', 'B']);
    expect(result.current.favoriteIds).toEqual(['A', 'other-tab', 'B']);
  });

  it('saves, as its button says, a recipe another tab saved first', () => {
    const { result } = renderHook(() => useFavorites());
    store(['A']);

    act(() => result.current.toggleFavorite('A'));

    expect(result.current.isFavorite('A')).toBe(true);
    expect(stored()).toEqual(['A']);
  });

  it('keeps favorites on screen while writes fail, and stores them when one works', () => {
    store(['A', 'B']);
    const { result } = renderHook(() => useFavorites());
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    act(() => result.current.toggleFavorite('C'));
    act(() => result.current.toggleFavorite('A'));
    expect(result.current.favoriteIds).toEqual(['B', 'C']);
    expect(stored()).toEqual(['A', 'B']);

    setItem.mockRestore();
    act(() => result.current.toggleFavorite('D'));
    expect(result.current.favoriteIds).toEqual(['B', 'C', 'D']);
    expect(stored()).toEqual(['B', 'C', 'D']);
  });
});
