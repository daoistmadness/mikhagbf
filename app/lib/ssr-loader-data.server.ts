import '@tanstack/react-start/server-only';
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

export async function getCurrentLoaderAuth(): Promise<ResolvedAuthSession | null> {
  const { getStartContext } = await import('@tanstack/start-storage-context');
  const request = getStartContext({ throwIfNotFound: false })?.request;
  if (!(request instanceof Request)) return null;
  const { resolveAuthenticatedSession } = await import('./auth-session');
  return resolveAuthenticatedSession(request);
}

export async function requireAuthenticatedLoaderSession(): Promise<ResolvedAuthSession> {
  const auth = await getCurrentLoaderAuth();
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
