import { QueryCache, QueryClient } from '@tanstack/react-query';
import { describeQueryFailure } from '@/lib/query-failure';
import { CATALOGUE_QUERY_KEYS } from './query-persister';

/**
 * QueryClient tuned for mobile: no window-focus refetch, mobile-friendly retry.
 * The catalogue is never garbage-collected: the persister saves whatever is in
 * memory, so a list collected here would be erased from disk on the next save.
 * `Infinity` sets no timer at all; a long finite `gcTime` would overflow
 * `setTimeout` (about 24 days) and collect the list at once.
 */
export function createQueryClient(): QueryClient {
  const client = new QueryClient({
    queryCache: new QueryCache({
      // Runs once per query after its retries are exhausted.
      onError: (error, query) => {
        console.warn(describeQueryFailure(query.queryKey, error));
      },
    }),
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: 2,
        staleTime: 5 * 60 * 1000,
      },
    },
  });
  for (const queryKey of CATALOGUE_QUERY_KEYS) {
    client.setQueryDefaults(queryKey, { gcTime: Number.POSITIVE_INFINITY });
  }
  return client;
}

export const queryClient = createQueryClient();
