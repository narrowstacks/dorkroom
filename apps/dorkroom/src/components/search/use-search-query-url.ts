import { useNavigate, useRouter } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type HomeSearchParams,
  homeSearchSchema,
} from '../../routes/search-schemas';

/**
 * How long typing has to pause before the query goes into the address.
 * Safari refuses more than 100 history writes in 30 seconds.
 */
export const SEARCH_URL_WRITE_MS = 350;

const isHome = (pathname: string) => /^\/*$/.test(pathname);

interface HistoryMove {
  location: { pathname: string };
  action: { type: string };
}

interface SearchQuery {
  text: string;
  /** The query came from the address (a reload, Back, a link), not typing. */
  restored: boolean;
}

export interface SearchQueryUrl extends SearchQuery {
  /** The box changed: shown at once, in the address once typing pauses. */
  change: (text: string) => void;
}

/**
 * The home page's search query, kept in its address (`/?q=tri-x+30s`), so
 * Back, a reload and a shared link bring the search back.
 *
 * The box owns the text. Its writes replace the current history entry, and
 * are never read back, so a slow navigation cannot undo a keystroke or move
 * the caret. Only a navigation that adds or moves between entries (Back,
 * Forward, the nav's Home link) puts the address's query in the box.
 */
export function useSearchQueryUrl(): SearchQueryUrl {
  const router = useRouter();
  const navigate = useNavigate();

  const address = useMemo(() => {
    let timer: number | undefined;
    let waiting: string | null = null;

    const read = () =>
      homeSearchSchema.parse(
        router.options.parseSearch(router.history.location.search)
      ).q ?? '';

    const cancel = () => {
      window.clearTimeout(timer);
      waiting = null;
    };

    const write = () => {
      const text = waiting;
      cancel();
      // The page stays up while the next one loads; its address is not ours.
      if (text === null || !isHome(router.history.location.pathname)) return;
      const { q } = homeSearchSchema.parse({ q: text });
      if ((q ?? '') === read()) return;
      void navigate({
        to: '/',
        replace: true,
        resetScroll: false,
        hash: true,
        state: true,
        search: (prev: HomeSearchParams) => ({ ...prev, q }),
      });
      // The router folds writes made in one tick into one entry. A link's
      // click may follow in this one, and Back has to find this entry.
      router.history.flush();
    };

    const schedule = (text: string) => {
      cancel();
      waiting = text;
      timer = window.setTimeout(write, SEARCH_URL_WRITE_MS);
    };

    return { read, write, schedule, cancel };
  }, [router, navigate]);

  const [query, setQuery] = useState<SearchQuery>(() => {
    const text = address.read();
    return { text, restored: text !== '' };
  });

  useEffect(() => {
    const unsubscribe = router.history.subscribe(
      ({ location, action }: HistoryMove) => {
        // A replace is this hook's own write, or the router tidying the address.
        if (action.type === 'REPLACE' || !isHome(location.pathname)) return;
        address.cancel();
        const text = address.read();
        setQuery({ text, restored: text !== '' });
      }
    );
    // Before any link's own handler, so leaving right after typing (Enter
    // clicks the top result) keeps the whole query on the entry left behind.
    document.addEventListener('click', address.write, true);
    return () => {
      unsubscribe();
      document.removeEventListener('click', address.write, true);
      address.cancel();
    };
  }, [router, address]);

  const change = useCallback(
    (text: string) => {
      setQuery({ text, restored: false });
      address.schedule(text);
    },
    [address]
  );

  return { ...query, change };
}
