import { ROUTE_DESCRIPTIONS, ROUTE_TITLES } from '@dorkroom/ui';
import { createFileRoute } from '@tanstack/react-router';
import { Suspense } from 'react';
import { lazyPage } from '../app/lib/lazy-page';
import { LoadingSpinner } from '../components/loading-spinner';
import { homeSearchSchema } from './search-schemas';

const HomePage = lazyPage(() => import('../app/pages/home-page'));

export const Route = createFileRoute('/')({
  validateSearch: homeSearchSchema,
  head: () => ({
    meta: [
      { title: ROUTE_TITLES['/'] },
      { name: 'description', content: ROUTE_DESCRIPTIONS['/'] },
      { property: 'og:title', content: ROUTE_TITLES['/'] },
      { property: 'og:description', content: ROUTE_DESCRIPTIONS['/'] },
    ],
    // A search (`/?q=`) is not a page of its own to a search engine.
    links: [{ rel: 'canonical', href: 'https://dorkroom.art/' }],
  }),
  loader: ({ preload }) => HomePage.preload(preload),
  component: () => (
    <Suspense fallback={<LoadingSpinner />}>
      <HomePage />
    </Suspense>
  ),
});
