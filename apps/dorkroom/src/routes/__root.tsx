import {
  allNavItems,
  cn,
  isLegacyBrowser,
  navigationCategories,
  NavigationDropdown,
  ROUTE_TITLES,
  ThemeToggle,
  Tooltip,
  useTheme,
} from '@dorkroom/ui';
import {
  createRootRouteWithContext,
  HeadContent,
  Link,
  Outlet,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { Beaker, GitBranch, Home, Newspaper, Settings } from 'lucide-react';
import { type MouseEvent, useEffect } from 'react';
import { redactAnalyticsUrl } from '../app/lib/analytics/redact';
import { usePreferenceAnalytics } from '../app/lib/analytics/use-preference-analytics';
import type { RouterContext } from '../app/lib/router-context';
import { MobileNav } from '../components/mobile-nav';
import { NavSearchButton, useNavSearch } from '../components/search/nav-search';

// Read once: the browser does not change while the page is open.
const speedInsightsDisabled = isLegacyBrowser();

/**
 * Moves focus to the page's content without following the link. With the
 * document's `<base href="/">` it points at `/#main-content`, which would
 * reload the home page without its search and leave any other page.
 */
function skipToContent(event: MouseEvent) {
  const main = document.getElementById('main-content');
  if (!main) return;
  event.preventDefault();
  main.tabIndex = -1;
  main.focus();
}

function RootComponent() {
  const { themeLocked } = useTheme();
  const router = useRouter();
  const routerState = useRouterState();
  const pathname = routerState.location.pathname;

  usePreferenceAnalytics();

  // The home page has its own search box: the nav's Search buttons focus it
  // there rather than open a second one.
  const navSearch = useNavSearch(pathname, pathname === '/');

  // Update document title based on route
  useEffect(() => {
    const normalisedPath = pathname.replace(/\/+$/, '') || '/';
    const pageTitle =
      ROUTE_TITLES[normalisedPath] ||
      allNavItems.find((item) => item.to === normalisedPath)?.label ||
      'Dorkroom';
    document.title =
      pageTitle === 'Dorkroom' ? 'Dorkroom' : `${pageTitle} - Dorkroom`;
  }, [pathname]);

  const handleNavigate = (path: string) => {
    router.navigate({ to: path });
  };

  // Get the deepest matched route's path pattern for Speed Insights tracking
  const routePattern =
    routerState.matches[routerState.matches.length - 1]?.fullPath ?? pathname;

  return (
    <>
      {/* Not on low-memory legacy browsers (#636): one more script and its
          performance observers on an interpreter-only engine. */}
      {!speedInsightsDisabled && (
        <SpeedInsights route={routePattern} beforeSend={redactAnalyticsUrl} />
      )}
      <HeadContent />
      <div
        className="isolate h-dvh"
        style={{ backgroundColor: 'var(--color-background)' }}
      >
        <a href="#main-content" className="skip-link" onClick={skipToContent}>
          Skip to content
        </a>
        <div className="relative z-10 min-h-dvh">
          {/* Background gradient as a document-anchored absolute layer that
              scrolls with the content, like a body background. Not
              `background-attachment: fixed` (re-rasterizes the gradient + SVG
              noise every scroll frame — the old scroll-jank source) and not
              `position: fixed` — iOS 26+ Safari clips fixed layers to the
              inner viewport and resizes them as the browser chrome collapses,
              which visibly clipped/jumped the background while scrolling.
              In-document pixels extend under the status bar and toolbars
              naturally. Gradient geometry uses svh units so it paints the
              first viewport identically regardless of document height (see
              utilities.css). */}
          <div className="backdrop-gradient" aria-hidden="true" />
          {/* Shown from lg (1024px): narrower, the nav pill and icon group
              overflow the window and the page scrolls sideways (#548), so
              phones and tablets get the floating menu toggle instead.
              Sticky (and backdrop-blurred) only at lg+, where the header is
              actually shown. Below lg it is display:none, but iOS 26+ Safari
              still samples hidden sticky elements' background-color for the
              status-bar/toolbar bands, which hijacked the tint that should
              come from .backdrop-gradient (see utilities.css). */}
          <header
            className="opaque-surface z-50 hidden border-b lg:sticky lg:top-[env(safe-area-inset-top)] lg:block lg:backdrop-blur"
            style={{
              backgroundColor: 'rgba(var(--color-background-rgb), 0.8)',
              borderColor: 'var(--color-border-muted)',
            }}
          >
            {/* Tighter below xl, and the wordmark is hidden there: with it the
                header needs about 1092px, so at 1024px it would overflow. */}
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-8 py-4 xl:gap-4 xl:px-10">
              <Link
                to="/"
                className="flex items-center gap-3"
                style={{ color: 'var(--color-text-primary)' }}
              >
                <span
                  className="flex size-9 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: 'rgba(var(--color-background-rgb), 0.1)',
                  }}
                >
                  <Beaker className="size-10" />
                </span>
                <span
                  className="sr-only text-2xl font-semibold tracking-tight xl:not-sr-only"
                  style={{ fontFamily: 'var(--font-family-display)' }}
                >
                  Dorkroom
                </span>
              </Link>
              <nav className="hidden flex-1 justify-center lg:flex">
                <div
                  className="relative flex max-w-full gap-1 rounded-full border p-1 text-sm backdrop-blur"
                  style={{
                    borderColor: 'var(--color-border-secondary)',
                    backgroundColor: 'rgba(var(--color-background-rgb), 0.5)',
                  }}
                >
                  <Link
                    to="/"
                    className={cn(
                      'flex min-w-fit items-center gap-2 rounded-full px-4 py-2 font-medium transition focus-visible:outline-none',
                      'focus-visible:ring-2',
                      'focus-visible:ring-[color:var(--color-focus-ring)]',
                      'text-[color:var(--color-text-tertiary)] hover:text-[color:var(--nav-hover-text)]',
                      pathname === '/' &&
                        'bg-[color:var(--color-text-primary)] text-[color:var(--color-background)] shadow-subtle hover:text-[color:var(--nav-active-hover-text)]'
                    )}
                  >
                    <Home className="size-4" />
                    Home
                  </Link>
                  {navigationCategories.map((category) => (
                    <NavigationDropdown
                      key={category.label}
                      label={category.label}
                      icon={category.icon}
                      items={category.items}
                      currentPath={pathname}
                      onNavigate={handleNavigate}
                    />
                  ))}
                </div>
              </nav>
              <div className="hidden items-center gap-2 lg:flex xl:gap-3">
                <NavSearchButton variant="header" search={navSearch} />
                <Tooltip label="Contribute on GitHub">
                  <a
                    href="https://github.com/narrowstacks/dorkroom"
                    target="_blank"
                    rel="noreferrer"
                    className="nav-button flex size-9 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]"
                    style={{
                      color: 'var(--color-text-primary)',
                      borderColor: 'var(--color-border-secondary)',
                      borderWidth: 1,
                      backgroundColor: 'transparent',
                    }}
                    aria-label="Contribute on GitHub"
                  >
                    <GitBranch className="size-4" />
                  </a>
                </Tooltip>
                <Tooltip label="Newsletter">
                  <a
                    href="https://news.dorkroom.art"
                    target="_blank"
                    rel="noreferrer"
                    className="nav-button flex size-9 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]"
                    style={{
                      color: 'var(--color-text-primary)',
                      borderColor: 'var(--color-border-secondary)',
                      borderWidth: 1,
                      backgroundColor: 'transparent',
                    }}
                    aria-label="Newsletter"
                  >
                    <Newspaper className="size-4" />
                  </a>
                </Tooltip>
                {!themeLocked && (
                  <Tooltip label="Themes">
                    <ThemeToggle variant="icon" />
                  </Tooltip>
                )}
                <Tooltip label="Settings">
                  <Link
                    to="/settings"
                    className="nav-button flex size-9 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]"
                    style={{
                      color: 'var(--color-text-primary)',
                      borderColor: 'var(--color-border-secondary)',
                      borderWidth: 1,
                      backgroundColor: 'transparent',
                    }}
                    aria-label="Settings"
                  >
                    <Settings className="size-4" />
                  </Link>
                </Tooltip>
              </div>
            </div>
          </header>

          {/* /development has its own search in reach, and two magnifying
              glasses on one phone screen read as one. The shortcut still works. */}
          {pathname.replace(/\/+$/, '') !== '/development' && (
            <NavSearchButton variant="fab" search={navSearch} />
          )}
          <MobileNav pathname={pathname} onNavigate={handleNavigate} />
          {navSearch.dialog}

          {/* Reserves space below the page content below lg (<1024px) so
              nothing at the bottom of a route's content can end up under the
              floating mobile-nav toggle (`MobileNav`, fixed bottom-right,
              size-12). At lg+ the toggle is hidden, so the padding is removed
              there. See issues #345 and #548. */}
          <main
            id="main-content"
            className="pb-[calc(env(safe-area-inset-bottom)+5rem)] lg:pb-0"
          >
            <Outlet />
          </main>
        </div>
      </div>
    </>
  );
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootComponent,
});
