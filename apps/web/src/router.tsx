import { createRouter } from '@tanstack/react-router';
import { Broken } from './shell/Broken.tsx';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
    scrollRestoration: true,
    // One page for everything missing, whichever route says so.
    notFoundMode: 'root',
    defaultErrorComponent: Broken,
  });
}
