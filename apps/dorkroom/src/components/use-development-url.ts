import type { RecipeUrlSearch, RecipeUrlSearchUpdater } from '@dorkroom/logic';
import { useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import type { WorkbenchUrlBinding } from '../app/pages/development-recipes/workbench-url-binding';

interface HistoryMove {
  location: ReturnType<typeof useRouter>['history']['location'];
  action: { type: string };
}

type Step = 'replace' | 'recipe' | 'overlay';

/**
 * The recipes page's URL and history. Filter changes replace the entry they are
 * on. Two things add one, so Back undoes them: a recipe opened from the prompt,
 * and on the phone an open sheet or dialog, whose entry repeats the URL under it.
 *
 * An overlay closed by its own button must not leave its entry behind, so
 * `close` goes back over it. That is asynchronous, and anything the page writes
 * meanwhile would land on the entry being left, so writes wait for it.
 */
export function useDevelopmentUrl(search: RecipeUrlSearch) {
  const router = useRouter();
  const navigate = useNavigate();
  const entryKey = useRouterState({
    select: (state) => state.location.state.__TSR_key,
  });
  // The history reports a traversal before the router's location follows, so it
  // counts only once the page is rendering that entry and its search.
  const [arrivingAt, setArrivingAt] = useState<string | null>(null);
  const [returns, setReturns] = useState(0);
  if (arrivingAt !== null && arrivingAt === entryKey) {
    setArrivingAt(null);
    setReturns(returns + 1);
  }

  const steps = useMemo(() => {
    let entry = router.history.location;
    let onBack: (() => void) | null = null;
    let closing: ReturnType<typeof setTimeout> | undefined;
    let isGoingBack = false;
    // Whether the overlay of the entry we are on is open. Its entry outlives it
    // on a reload and on going forward again, and is then an entry like any other.
    let isOverlayOpen = false;
    let waiting: (() => void)[] = [];

    const isOnOverlay = () =>
      router.history.location.state.developmentOverlay === true;

    const goBack = () => {
      isGoingBack = true;
      router.history.back();
    };

    const write = (update: RecipeUrlSearchUpdater, step: Step) => {
      if (isGoingBack) {
        waiting.push(() => write(update, step));
        return;
      }
      // A recipe picked in a sheet goes on the entry under it, which first takes
      // what the sheet changed, so Back returns to the search that found it.
      if (step === 'recipe' && isOverlayOpen && isOnOverlay()) {
        router.history.flush();
        waiting.push(() => write(update, step));
        goBack();
        return;
      }
      // The router folds writes made in one tick into one entry.
      if (step !== 'replace') router.history.flush();
      void navigate({
        to: '.',
        // An entry left over from a sheet that a reload closed is taken over.
        replace: step === 'replace' || (step === 'recipe' && isOnOverlay()),
        resetScroll: false,
        hash: true,
        state: (prev) => ({
          ...prev,
          developmentPageKey: prev.developmentPageKey ?? prev.__TSR_key,
          developmentOverlay:
            step === 'replace' ? prev.developmentOverlay : step === 'overlay',
        }),
        search: (prev: RecipeUrlSearch) => update(prev),
      });
    };

    const binding: Omit<WorkbenchUrlBinding, 'search'> = {
      replaceSearch: (update) => write(update, 'replace'),
      pushSearch: (update) => write(update, 'recipe'),
      overlayStep: {
        open: (handler) => {
          clearTimeout(closing);
          onBack = handler;
          // One that is left over from a reload, or that has just closed, is reused.
          if (isGoingBack || !isOnOverlay()) write((prev) => prev, 'overlay');
          isOverlayOpen = true;
        },
        close: () => {
          onBack = null;
          // After every effect of this commit, one of which may be a recipe
          // already going back over the entry.
          closing = setTimeout(() => {
            if (!isOnOverlay() || isGoingBack) return;
            goBack();
          }, 0);
        },
      },
    };

    let carrying: ReturnType<typeof setTimeout> | undefined;
    const listen = () => {
      const unsubscribe = router.history.subscribe(
        ({ location, action }: HistoryMove) => {
          const from = entry;
          entry = location;
          if (!['BACK', 'FORWARD', 'GO'].includes(action.type)) return;
          const wasGoingBack = isGoingBack;
          isGoingBack = false;
          const held = waiting;
          waiting = [];
          if (location.pathname !== from.pathname) return;
          const closesOverlay =
            action.type === 'BACK' && (wasGoingBack || isOverlayOpen);
          // Another may have opened on the way back; its entry is in `held`.
          isOverlayOpen = wasGoingBack && onBack !== null;
          if (!closesOverlay) {
            setArrivingAt(location.state.__TSR_key ?? null);
            return;
          }
          if (!wasGoingBack) {
            onBack?.();
            onBack = null;
          }
          // What changed under the overlay, such as the search text, was written to
          // its entry. Carry it down, once the router is on this one.
          const left: RecipeUrlSearch = router.options.parseSearch(from.search);
          carrying = setTimeout(() => {
            write(() => left, 'replace');
            for (const run of held) run();
          }, 0);
        }
      );
      return () => {
        unsubscribe();
        clearTimeout(closing);
        clearTimeout(carrying);
      };
    };

    return { binding, listen };
  }, [router, navigate]);

  useEffect(() => {
    const stop = steps.listen();
    return () => stop();
  }, [steps]);

  const url = useMemo<WorkbenchUrlBinding>(
    () => ({ search, ...steps.binding }),
    [search, steps]
  );
  return { url, returns };
}
