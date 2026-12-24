import { createRouter } from '@tanstack/react-router';
import { Broken } from '@/platform/Broken.tsx';
import { tellFromBrowser, watchBrowser } from '@/platform/browser-errors.ts';
import { countVisits } from '@/platform/visits.ts';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  watchBrowser();
  const router = createRouter({
    routeTree,
    defaultPreload: 'intent',
    scrollRestoration: true,
    defaultErrorComponent: Broken,
    defaultOnCatch: tellFromBrowser,
  });
  countVisits(router);
  return router;
}
