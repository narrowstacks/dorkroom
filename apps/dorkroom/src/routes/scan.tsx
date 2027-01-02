import { ROUTE_DESCRIPTIONS, ROUTE_TITLES } from '@dorkroom/ui';
import { createFileRoute } from '@tanstack/react-router';
import { Suspense } from 'react';
import { lazyPage } from '../app/lib/lazy-page';
import { LoadingSpinner } from '../components/loading-spinner';

const ScanPage = lazyPage(() => import('../app/pages/scan/scan-page'));

export const Route = createFileRoute('/scan')({
  head: () => ({
    meta: [
      { title: `${ROUTE_TITLES['/scan']} - Dorkroom` },
      { name: 'description', content: ROUTE_DESCRIPTIONS['/scan'] },
      { property: 'og:title', content: ROUTE_TITLES['/scan'] },
      { property: 'og:description', content: ROUTE_DESCRIPTIONS['/scan'] },
    ],
  }),
  loader: ({ preload }) => ScanPage.preload(preload),
  component: () => (
    <Suspense fallback={<LoadingSpinner />}>
      <ScanPage />
    </Suspense>
  ),
});
