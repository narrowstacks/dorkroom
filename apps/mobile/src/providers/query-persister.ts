// MMKV-backed persister for the TanStack Query cache. A darkroom is dark and
// often has no signal, so we persist the reference catalogue (films /
// developers / combinations) to disk and rehydrate it on launch: the recipe
// browser and film picker work fully offline after the first successful fetch,
// however long ago that was and however many refetches have failed since.
//
// MMKV is synchronous, so we use the *sync* storage persister. The cache lives
// in its own MMKV instance, separate from the localStorage shim and the film
// log, to keep namespaces clean.
import {
  combinationsQueryOptions,
  developersQueryOptions,
  filmsQueryOptions,
} from '@dorkroom/logic';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { hashKey } from '@tanstack/react-query';
import type {
  PersistedClient,
  PersistQueryClientOptions,
} from '@tanstack/react-query-persist-client';
import { createMMKV } from 'react-native-mmkv';
import { CATALOGUE_BUSTER } from './catalogue-shape';

const CACHE_KEY = 'dorkroom-query-cache';

const cacheStorage = createMMKV({ id: CACHE_KEY });

/**
 * A DOM `Storage`-shaped view over the cache MMKV instance — the minimal
 * getItem/setItem/removeItem surface the sync persister needs.
 */
const persisterStorage = {
  getItem: (key: string): string | null => cacheStorage.getString(key) ?? null,
  setItem: (key: string, value: string): void => {
    cacheStorage.set(key, value);
  },
  removeItem: (key: string): void => {
    cacheStorage.remove(key);
  },
};

/**
 * The only queries saved to disk, and the only ones never garbage-collected.
 * Anything else a screen fetches lives in memory. A list added here also needs
 * its row shape in `catalogue-shape.ts`.
 */
export const CATALOGUE_QUERY_KEYS = [
  filmsQueryOptions().queryKey,
  developersQueryOptions().queryKey,
  combinationsQueryOptions().queryKey,
];

const catalogueHashes = new Set(
  CATALOGUE_QUERY_KEYS.map((queryKey) => hashKey(queryKey))
);

/**
 * Saves a query whose last refetch failed as its last good load. The failure
 * belongs to the session it happened in: the next launch should start from the
 * data, not from an error. An `Error` does not survive JSON either (its message
 * is lost, and a circular `cause` would make the whole save fail).
 * `dataUpdatedAt` is kept, so the restored list is still stale and refetches.
 */
function serializeLastGood(client: PersistedClient): string {
  return JSON.stringify({
    ...client,
    clientState: {
      ...client.clientState,
      queries: client.clientState.queries.map((query) => ({
        ...query,
        state: {
          ...query.state,
          status: 'success',
          error: null,
          fetchFailureCount: 0,
          fetchFailureReason: null,
        },
      })),
    },
  });
}

/** How the catalogue is saved and restored, for `PersistQueryClientProvider`. */
export const queryPersistOptions: Omit<
  PersistQueryClientOptions,
  'queryClient'
> = {
  persister: createSyncStoragePersister({
    storage: persisterStorage,
    key: 'dorkroom-query-cache-v1',
    serialize: serializeLastGood,
  }),
  // Never too old to use offline. The buster drops it instead, when the rows
  // no longer match what this build reads.
  maxAge: Number.POSITIVE_INFINITY,
  buster: CATALOGUE_BUSTER,
  dehydrateOptions: {
    // The library default keeps only `status: 'success'`, but a failed refetch
    // sets 'error' while the data is still there.
    shouldDehydrateQuery: (query) =>
      query.state.data !== undefined && catalogueHashes.has(query.queryHash),
  },
};
