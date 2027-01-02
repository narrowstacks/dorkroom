import {
  type HomeSearchData,
  useCombinations,
  useDevelopers,
  useFilms,
} from '@dorkroom/logic';
import { useCallback, useMemo, useState } from 'react';

export interface SearchDataState {
  data: HomeSearchData;
  /** Start fetching (idempotent). */
  load: () => void;
  /**
   * What failed to load, as a sentence ("Recipes could not load."), or null.
   * Calculator answers work either way.
   */
  loadError: string | null;
}

/** "Recipes", "Films and recipes", "Films, developers and recipes". */
function listOf(parts: readonly string[]): string {
  const text =
    parts.length > 1
      ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
      : (parts[0] ?? '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The catalog the search reads, fetched only once someone shows interest
 * in searching (`load`). The recipes alone are about 500 KB, so the first
 * paint never waits on them: until they arrive the box answers calculator
 * queries, which need no data. Data already cached (say, from /development)
 * is used at once.
 *
 * `searching` (the box has a query) counts as interest too: a query restored
 * from the page's address needs its answer without a touch.
 */
export function useSearchData(searching: boolean): SearchDataState {
  const [wanted, setWanted] = useState(false);
  const enabled = wanted || searching;
  const films = useFilms({ enabled });
  const developers = useDevelopers({ enabled });
  const combinations = useCombinations({ enabled });
  const data = useMemo(
    () => ({
      films: films.data,
      developers: developers.data,
      combinations: combinations.data,
    }),
    [films.data, developers.data, combinations.data]
  );
  const load = useCallback(() => setWanted(true), []);
  const failed = [
    ...(films.isError ? ['films'] : []),
    ...(developers.isError ? ['developers'] : []),
    ...(combinations.isError ? ['recipes'] : []),
  ];
  return {
    data,
    load,
    loadError: failed.length ? `${listOf(failed)} could not load.` : null,
  };
}
