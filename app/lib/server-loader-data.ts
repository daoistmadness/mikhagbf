import { createIsomorphicFn } from '@tanstack/react-start';
import { getStartContext } from '@tanstack/start-storage-context';
import type { DashboardData } from './services/dashboard';
import type { AccountProfile } from './services/profile';
import type { PublicExportStatus } from './services/public-export';

async function getServerAuth() {
  const request = getStartContext({ throwIfNotFound: false })?.request;
  if (!(request instanceof Request)) return null;

  const { resolveAuthenticatedSession } = await import('./auth-session');
  const auth = await resolveAuthenticatedSession(request);
  return auth ? { auth, request } : null;
}

/** Keep server-only D1 services out of the browser route bundle. */
export const loadDashboardData = createIsomorphicFn()
  .client(async (): Promise<DashboardData | null> => null)
  .server(async (): Promise<DashboardData | null> => {
    const context = await getServerAuth();
    if (!context) return null;

    const { getDashboardData } = await import('./services/dashboard');
    return getDashboardData(context.auth.db, context.auth.user.id);
  });

export const loadCharactersData = createIsomorphicFn()
  .client(async (): Promise<unknown | null> => null)
  .server(async (): Promise<unknown | null> => {
    const context = await getServerAuth();
    if (!context) return null;

    const { listCharacters } = await import('./services/characters');
    return listCharacters(context.auth.db, context.auth.user.id, { limit: 100, offset: 0 });
  });

export const loadProfileData = createIsomorphicFn()
  .client(async (): Promise<{ status: PublicExportStatus; profile: AccountProfile } | null> => null)
  .server(async (): Promise<{ status: PublicExportStatus; profile: AccountProfile } | null> => {
    const context = await getServerAuth();
    if (!context) return null;

    const origin = new URL(context.request.url).origin;
    const [{ getPublicExportStatus }, { getAccountProfile }, { resolveSiteOrigin }] = await Promise.all([
      import('./services/public-export'),
      import('./services/profile'),
      import('./site')
    ]);
    const [status, profile] = await Promise.all([
      getPublicExportStatus(context.auth.db, context.auth.user.id, origin, resolveSiteOrigin(origin)),
      getAccountProfile(context.auth.db, context.auth.user.id)
    ]);
    return { status, profile };
  });
