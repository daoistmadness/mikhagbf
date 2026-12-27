import { createServerFn } from '@tanstack/react-start';

export const loadCharactersPageData = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./ssr-loader-data.server');
  return loader.loadCharactersPageDataForAuthenticatedUser(await loader.requireAuthenticatedLoaderSession());
});

export const loadDashboardPageData = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./ssr-loader-data.server');
  return loader.loadDashboardPageDataForAuthenticatedUser(await loader.requireAuthenticatedLoaderSession());
});

export const loadWeaponsPageData = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./ssr-loader-data.server');
  return loader.loadWeaponsPageDataForAuthenticatedUser(await loader.requireAuthenticatedLoaderSession());
});

export const loadSummonsPageData = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./ssr-loader-data.server');
  return loader.loadSummonsPageDataForAuthenticatedUser(await loader.requireAuthenticatedLoaderSession());
});

export const loadTeamsPageData = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./ssr-loader-data.server');
  return loader.loadTeamsPageDataForAuthenticatedUser(await loader.requireAuthenticatedLoaderSession());
});

export const loadReadinessPageData = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./ssr-loader-data.server');
  return loader.loadReadinessPageDataForAuthenticatedUser(await loader.requireAuthenticatedLoaderSession());
});

export const loadRecurringTasksPageData = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./ssr-loader-data.server');
  return loader.loadRecurringTasksPageDataForAuthenticatedUser(await loader.requireAuthenticatedLoaderSession());
});

export const loadSyncToolPageData = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./ssr-loader-data.server');
  return loader.loadSyncToolPageDataForAuthenticatedUser(await loader.requireAuthenticatedLoaderSession());
});

export const loadSetupManagePageData = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./ssr-loader-data.server');
  const auth = await loader.getCurrentLoaderAuth();
  return loader.loadSetupManagePageDataForAuthenticatedUser(auth);
});
