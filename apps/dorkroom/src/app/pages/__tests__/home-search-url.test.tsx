import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  type RouterHistory,
  RouterProvider,
} from '@tanstack/react-router';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEARCH_URL_WRITE_MS } from '../../../components/search/use-search-query-url';
import { parseSearch, stringifySearch } from '../../../routes/search-params';
import { homeSearchSchema } from '../../../routes/search-schemas';
import { redactAnalyticsUrl } from '../../lib/analytics/redact';
import { SITE_SEARCH_SETTLE_MS } from '../../lib/analytics/use-site-search-analytics';
import { HomePage } from '../home-page';

/** Every route the home page links to. */
const LINKED_PATHS = [
  '/border',
  '/stops',
  '/resize',
  '/mat',
  '/reciprocity',
  '/development',
  '/negative-inverter',
  '/scan',
  '/lenses',
  '/exposure',
  '/films',
  '/privacy',
];

let histories: RouterHistory[] = [];

/** The home page on the real browser history, opened at `url`. */
async function openAt(url: string) {
  window.history.pushState({}, '', url);
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <Link to="/">Nav home</Link>
        <Outlet />
      </>
    ),
  });
  const history = createBrowserHistory();
  histories.push(history);
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      createRoute({
        getParentRoute: () => rootRoute,
        path: '/',
        validateSearch: homeSearchSchema,
        component: HomePage,
      }),
      ...LINKED_PATHS.map((path) =>
        createRoute({
          getParentRoute: () => rootRoute,
          path,
          component: () => <p>{path} page</p>,
        })
      ),
    ]),
    history,
    parseSearch,
    stringifySearch,
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  await screen.findByRole('heading', { level: 1 });
}

const box = () => screen.getByRole('combobox', { name: /search/i });
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const pause = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const address = () => window.location.pathname + window.location.search;

describe('the search in the address', () => {
  const requests: string[] = [];

  beforeEach(() => {
    requests.length = 0;
    vi.stubGlobal('fetch', (input: string | URL | Request) => {
      requests.push(input instanceof Request ? input.url : String(input));
      return Promise.resolve(
        Response.json({ films: 1, developers: 1, combinations: 1 })
      );
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
    for (const history of histories) history.destroy();
    histories = [];
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.va;
  });

  it('writes a settled query over the same history entry', async () => {
    await openAt('/?utm_source=x');
    const entries = window.history.length;

    for (const text of ['1', '12', '12s', '12s +1/3 ']) type(text);
    expect(address()).toBe('/?utm_source=x');
    await pause(SEARCH_URL_WRITE_MS + 50);

    expect(address()).toBe('/?utm_source=x&q=12s+%2B1%2F3');
    expect(window.history.length).toBe(entries);
    // The trailing space the address leaves out stays in the box.
    expect(box()).toHaveValue('12s +1/3 ');
  });

  it('removes q when the box is cleared', async () => {
    await openAt('/?q=12s+%2B1%2F3');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await pause(SEARCH_URL_WRITE_MS + 50);

    expect(address()).toBe('/');
    expect(box()).toHaveValue('');
  });

  it('never puts an older address back into the box while typing goes on', async () => {
    await openAt('/');
    let text = '';
    for (const char of '8x10 to 11x14 12s') {
      text += char;
      type(text);
      // Every other key lets a write land.
      await pause(text.length % 2 ? SEARCH_URL_WRITE_MS + 10 : 1);
      expect(box()).toHaveValue(text);
    }
  });

  it('opens at the search, answered, without taking focus', async () => {
    await openAt('/?q=12s+%2B1%2F3');

    expect(box()).toHaveValue('12s +1/3');
    expect(
      await screen.findByRole('article', { name: '12s +0.33 stops' })
    ).toBeInTheDocument();
    expect(box()).not.toHaveFocus();
  });

  it('fetches the catalog for a search in the address, and not for none', async () => {
    await openAt('/');
    expect(requests.some((url) => url.includes('/api/films'))).toBe(false);
    cleanup();

    await openAt('/?q=hp5');
    await waitFor(() =>
      expect(requests.some((url) => url.includes('/api/films'))).toBe(true)
    );
    // The catalog is fetched whole: the search text is in no request.
    expect(requests.join()).not.toContain('hp5');
  });

  it('comes back after an answer opened before the write was due', async () => {
    await openAt('/');
    await screen.findByRole('article', { name: /8×10/ });
    type('12s +1/3');
    await screen.findByRole('article', { name: '12s +0.33 stops' });
    fireEvent.keyDown(box(), { key: 'Enter' });
    await screen.findByText('/stops page');
    // The dropped timer must not write to the page now open.
    await pause(SEARCH_URL_WRITE_MS + 50);
    expect(window.location.pathname).toBe('/stops');

    act(() => window.history.back());

    await waitFor(() => expect(box()).toHaveValue('12s +1/3'));
    expect(address()).toBe('/?q=12s+%2B1%2F3');
  });

  it('clears on the nav’s Home link, and Back brings the search back', async () => {
    await openAt('/?q=12s+%2B1%2F3');
    fireEvent.click(screen.getByRole('link', { name: 'Nav home' }));
    await waitFor(() => expect(box()).toHaveValue(''));
    expect(address()).toBe('/');

    act(() => window.history.back());
    await waitFor(() => expect(box()).toHaveValue('12s +1/3'));
  });

  describe('analytics', () => {
    const va = vi.fn();
    beforeEach(() => {
      va.mockReset();
      window.va = va;
    });

    it('does not count a restored search until it is edited', async () => {
      await openAt('/?q=12s+%2B1%2F3');
      await screen.findByRole('article', { name: '12s +0.33 stops' });
      await pause(SITE_SEARCH_SETTLE_MS * 2);
      expect(va).not.toHaveBeenCalled();

      type('12s +1/2');
      await pause(SITE_SEARCH_SETTLE_MS * 2);
      expect(va).toHaveBeenCalledTimes(1);
    });

    it('sends nothing of the search, in the event or its address', async () => {
      await openAt('/');
      await screen.findByRole('article', { name: /8×10/ });
      type('11x14 6x7 1.45');
      await pause(SITE_SEARCH_SETTLE_MS * 2);
      expect(address()).toBe('/?q=11x14+6x7+1.45');

      expect(va).toHaveBeenCalledTimes(1);
      // What Vercel's script posts: the event, with the page's address
      // through the `beforeSend` main.tsx installs.
      const sent = JSON.stringify([
        va.mock.calls,
        redactAnalyticsUrl({ type: 'event', url: window.location.href }),
      ]);
      expect(sent).toContain('home_search');
      expect(sent).not.toMatch(/11x14|6x7|1\.45|q=/);
      expect(document.title).not.toContain('11x14');
    });
  });
});
