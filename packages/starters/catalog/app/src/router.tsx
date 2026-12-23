import { createRouter } from '@tanstack/react-router';
import { Broken } from '@/platform/Broken.tsx';
import { tellFromBrowser, watchBrowser } from '@/platform/browser-errors.ts';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  watchBrowser();
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
    scrollRestoration: true,
    defaultErrorComponent: Broken,
    defaultOnCatch: tellFromBrowser,
  });
}
