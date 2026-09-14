import { createServerFn } from '@tanstack/react-start';
import type { ResolvedAuthSession } from './auth-session';
import { isAdministrator } from './admin-auth';
import { listAllCharactersForRoster } from './services/characters';
import { getDashboardData } from './services/dashboard';
import { listGrids } from './services/grids';
import { listAllSummonsForRoster, listAllWeaponsForRoster } from './services/inventory';
import { buildReadinessReport } from './services/readiness-service';
import { getRecurringTasks } from './services/recurring-tasks';
import { listTeams } from './services/teams';

export type LoaderAuthContext = Pick<ResolvedAuthSession, 'db' | 'user'>;

async function currentServerRequest() {
  const { getStartContext } = await import('@tanstack/start-storage-context');
  const request = getStartContext({ throwIfNotFound: false })?.request;
  if (!(request instanceof Request)) throw new Error('SSR loader request context unavailable.');
  return request;
}

export async function requireAuthenticatedLoaderSession(): Promise<ResolvedAuthSession> {
  const request = await currentServerRequest();
  const { resolveAuthenticatedSession } = await import('./auth-session');
  const auth = await resolveAuthenticatedSession(request);
  if (!auth) throw new Error('Authentication required.');
  return auth;
}

export async function loadCharactersPageDataForAuthenticatedUser(auth: LoaderAuthContext) {
  const result = await listAllCharactersForRoster(auth.db, auth.user.id);
  return {
    total: result.total,
    limit: result.limit,
    offset: result.offset,
    data: result.data.map(({ id, name, element, version, imageFile, imageUrl, isOwned, notes, level, awakeningType, awakeningLevel, empNotes, ringEarringNotes, roleTags, isFavorite }) => ({
      id,
      name,
      element,
      version,
      imageFile,
      imageUrl,
      isOwned,
      notes,
      level,
      awakeningType,
      awakeningLevel,
      empNotes,
      ringEarringNotes,
      roleTags,
      isFavorite
    }))
  };
}

export function loadDashboardPageDataForAuthenticatedUser(auth: LoaderAuthContext) {
  return getDashboardData(auth.db, auth.user.id);
}

export function loadWeaponsPageDataForAuthenticatedUser(auth: LoaderAuthContext) {
  return listAllWeaponsForRoster(auth.db, auth.user.id);
}

export function loadSummonsPageDataForAuthenticatedUser(auth: LoaderAuthContext) {
  return listAllSummonsForRoster(auth.db, auth.user.id);
}

export async function loadTeamsPageDataForAuthenticatedUser(auth: LoaderAuthContext) {
  const [teams, characters, grids] = await Promise.all([
    listTeams(auth.db, auth.user.id),
    listAllCharactersForRoster(auth.db, auth.user.id),
    listGrids(auth.db, auth.user.id)
  ]);
  const characterOptions = characters.data.map(({ id, name, element, version, isOwned }) => ({ id, name, element, version, isOwned }));
  return {
    teams: { data: teams.data },
    characters: { data: characterOptions },
    grids: { data: grids.data }
  };
}

export async function loadReadinessPageDataForAuthenticatedUser(auth: LoaderAuthContext) {
  return buildReadinessReport(auth.db, auth.user.id);
}

export async function loadRecurringTasksPageDataForAuthenticatedUser(auth: LoaderAuthContext) {
  return {
    data: await getRecurringTasks(auth.db, {
      userId: auth.user.id,
      frequency: 'all',
      includeDisabled: true
    })
  };
}

export function loadSyncToolPageDataForAuthenticatedUser(auth: LoaderAuthContext) {
  return { accessDenied: !isAdministrator(auth) };
}

export async function loadSetupManagePageDataForAuthenticatedUser(auth: LoaderAuthContext | null) {
  if (!auth) return { isAdmin: false, guides: [], error: 'Sign in to manage setup guides.' };
  if (!isAdministrator(auth)) return { isAdmin: false, guides: [], error: 'Administrator privileges are required.' };

  const { listSetupGuides } = await import('./services/setup-guides');
  const guides = await listSetupGuides(auth.db, { publishedOnly: false });
  return { isAdmin: true, guides };
}

export const loadCharactersPageData = createServerFn({ method: 'GET' }).handler(async () => {
  return loadCharactersPageDataForAuthenticatedUser(await requireAuthenticatedLoaderSession());
});

export const loadDashboardPageData = createServerFn({ method: 'GET' }).handler(async () => {
  return loadDashboardPageDataForAuthenticatedUser(await requireAuthenticatedLoaderSession());
});

export const loadWeaponsPageData = createServerFn({ method: 'GET' }).handler(async () => {
  return loadWeaponsPageDataForAuthenticatedUser(await requireAuthenticatedLoaderSession());
});

export const loadSummonsPageData = createServerFn({ method: 'GET' }).handler(async () => {
  return loadSummonsPageDataForAuthenticatedUser(await requireAuthenticatedLoaderSession());
});

export const loadTeamsPageData = createServerFn({ method: 'GET' }).handler(async () => {
  return loadTeamsPageDataForAuthenticatedUser(await requireAuthenticatedLoaderSession());
});

export const loadReadinessPageData = createServerFn({ method: 'GET' }).handler(async () => {
  return loadReadinessPageDataForAuthenticatedUser(await requireAuthenticatedLoaderSession());
});

export const loadRecurringTasksPageData = createServerFn({ method: 'GET' }).handler(async () => {
  return loadRecurringTasksPageDataForAuthenticatedUser(await requireAuthenticatedLoaderSession());
});

export const loadSyncToolPageData = createServerFn({ method: 'GET' }).handler(async () => {
  return loadSyncToolPageDataForAuthenticatedUser(await requireAuthenticatedLoaderSession());
});

export const loadSetupManagePageData = createServerFn({ method: 'GET' }).handler(async () => {
  const { resolveAuthenticatedSession } = await import('./auth-session');
  const { getStartContext } = await import('@tanstack/start-storage-context');
  const request = getStartContext({ throwIfNotFound: false })?.request;
  const auth = request instanceof Request ? await resolveAuthenticatedSession(request) : null;
  return loadSetupManagePageDataForAuthenticatedUser(auth);
});
