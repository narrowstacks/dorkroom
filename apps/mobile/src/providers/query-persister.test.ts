import {
  combinationsQueryOptions,
  developersQueryOptions,
  filmsQueryOptions,
} from '@dorkroom/logic';
import { type QueryClient, QueryObserver } from '@tanstack/react-query';
import {
  type PersistedClient,
  persistQueryClientRestore,
  persistQueryClientSubscribe,
} from '@tanstack/react-query-persist-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { combo, developer, film } from '@/test/fixtures';
import { createQueryClient } from './query-client';
import { queryPersistOptions } from './query-persister';

const DAY = 24 * 60 * 60 * 1000;
const FILMS = [film({ slug: 'hp5' })];
const DEVELOPERS = [developer({ slug: 'd76' })];
const COMBINATIONS = [combo({ uuid: 'c1' })];
const KEYS = {
  films: filmsQueryOptions().queryKey,
  developers: developersQueryOptions().queryKey,
  combinations: combinationsQueryOptions().queryKey,
};

const online = async <T>(data: T): Promise<T> => data;
const offline = async (): Promise<never> => {
  const error = new Error('Network request failed');
  // A cause that points back at itself cannot go through JSON.stringify.
  error.cause = { error };
  throw error;
};

let stops: Array<() => void> = [];

/** A cold launch: a new client, restored from MMKV, then saving to it. */
async function launch(): Promise<QueryClient> {
  const client = createQueryClient();
  const options = { ...queryPersistOptions, queryClient: client };
  await persistQueryClientRestore(options);
  stops.push(persistQueryClientSubscribe(options));
  return client;
}

/** The app is killed after its throttled save has run. */
async function quit(client: QueryClient): Promise<void> {
  await vi.advanceTimersByTimeAsync(2000);
  for (const stop of stops) stop();
  stops = [];
  client.clear();
}

/** Opens a screen on the three lists, as `useQuery` does, until they settle. */
async function openCatalogue(client: QueryClient, isOnline: boolean) {
  const observers = {
    films: new QueryObserver(client, {
      ...filmsQueryOptions(),
      queryFn: () => (isOnline ? online(FILMS) : offline()),
    }),
    developers: new QueryObserver(client, {
      ...developersQueryOptions(),
      queryFn: () => (isOnline ? online(DEVELOPERS) : offline()),
    }),
    combinations: new QueryObserver(client, {
      ...combinationsQueryOptions(),
      queryFn: () => (isOnline ? online(COMBINATIONS) : offline()),
    }),
  };
  const all = Object.values(observers);
  const unsubscribes = [
    observers.films.subscribe(() => {}),
    observers.developers.subscribe(() => {}),
    observers.combinations.subscribe(() => {}),
  ];
  const wasFetching = all.every(
    (observer) => observer.getCurrentResult().isFetching
  );
  // Past both retries (1s, then 2s).
  await vi.advanceTimersByTimeAsync(10_000);
  const results = {
    films: observers.films.getCurrentResult(),
    developers: observers.developers.getCurrentResult(),
    combinations: observers.combinations.getCurrentResult(),
  };
  for (const unsubscribe of unsubscribes) unsubscribe();
  return { wasFetching, results };
}

function expectCatalogue(client: QueryClient) {
  expect(client.getQueryData(KEYS.films)).toEqual(FILMS);
  expect(client.getQueryData(KEYS.developers)).toEqual(DEVELOPERS);
  expect(client.getQueryData(KEYS.combinations)).toEqual(COMBINATIONS);
}

/** The first online session, which puts the catalogue on disk. */
async function loadOnce() {
  const client = await launch();
  await openCatalogue(client, true);
  await quit(client);
}

describe('offline catalogue', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date('2026-01-01T12:00:00Z') });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await queryPersistOptions.persister.removeClient();
  });

  afterEach(() => {
    for (const stop of stops) stop();
    stops = [];
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('survives one offline launch after another', async () => {
    await loadOnce();

    for (let i = 0; i < 4; i += 1) {
      vi.setSystemTime(Date.now() + DAY);
      const client = await launch();
      expectCatalogue(client);

      const { wasFetching, results } = await openCatalogue(client, false);
      // Stale, so it tries; the failure leaves the data and is not a failed load.
      expect(wasFetching).toBe(true);
      for (const result of Object.values(results)) {
        expect(result.status).toBe('error');
        expect(result.isLoadingError).toBe(false);
      }
      expectCatalogue(client);
      await quit(client);
    }
  });

  it('starts the next launch from the data, not the failure, and refetches', async () => {
    await loadOnce();
    vi.setSystemTime(Date.now() + DAY);
    const failed = await launch();
    await openCatalogue(failed, false);
    await quit(failed);

    const client = await launch();
    expect(client.getQueryState(KEYS.films)).toMatchObject({
      status: 'success',
      fetchStatus: 'idle',
      error: null,
      fetchFailureReason: null,
    });

    const { wasFetching, results } = await openCatalogue(client, true);
    expect(wasFetching).toBe(true);
    expect(results.films.isSuccess).toBe(true);
    expect(results.films.dataUpdatedAt).toBeGreaterThan(
      new Date('2026-01-02T00:00:00Z').getTime()
    );
  });

  it('is restored after a year unused', async () => {
    await loadOnce();
    vi.setSystemTime(Date.now() + 365 * DAY);
    expectCatalogue(await launch());
  });

  it('is never collected while the app stays open with no screen on it', async () => {
    await loadOnce();
    const client = await launch();
    await vi.advanceTimersByTimeAsync(60 * DAY);
    expectCatalogue(client);
  });

  it('keeps the lists a session never opened', async () => {
    await loadOnce();
    const client = await launch();
    client.setQueryData(KEYS.films, [film({ slug: 'fp4' })]);
    await quit(client);

    const next = await launch();
    expect(next.getQueryData(KEYS.films)).toEqual([film({ slug: 'fp4' })]);
    expect(next.getQueryData(KEYS.combinations)).toEqual(COMBINATIONS);
  });

  it('saves no other query, and no list that never loaded', async () => {
    const client = await launch();
    client.setQueryData(['stats', 'counts'], { films: 1 });
    client.setQueryData(KEYS.films, FILMS);
    await client
      .fetchQuery({ queryKey: KEYS.developers, queryFn: offline, retry: false })
      .catch(() => undefined);
    await quit(client);

    const saved = await queryPersistOptions.persister.restoreClient();
    expect(saved?.clientState.queries.map((query) => query.queryKey)).toEqual([
      KEYS.films,
    ]);
  });

  it('drops rows saved with another shape', async () => {
    await loadOnce();
    const saved = await queryPersistOptions.persister.restoreClient();
    if (!saved) throw new Error('Nothing was saved');
    // What builds before the buster wrote.
    const old: PersistedClient = { ...saved, buster: '' };
    await queryPersistOptions.persister.persistClient(old);
    await vi.advanceTimersByTimeAsync(2000);

    const client = await launch();
    expect(client.getQueryData(KEYS.films)).toBeUndefined();
    expect(await queryPersistOptions.persister.restoreClient()).toBeUndefined();
  });
});
