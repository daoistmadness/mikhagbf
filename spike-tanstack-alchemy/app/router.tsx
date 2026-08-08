import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';

export function createSpikeRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createSpikeRouter>;
  }
}
