import { createServerFn } from '@tanstack/react-start';
import { getStartContext } from '@tanstack/start-storage-context';
import { z } from 'zod';
import type { ResolvedAuthSession } from './auth-session';
import { listAllSummonsForRoster, listAllWeaponsForRoster } from './services/inventory';
import { getGrid, isCombatElement, listGrids } from './services/grids';

const gridLoaderInput = z.object({
  element: z.string().min(1),
  gridId: z.number().int().positive().optional()
});

export type GridLoaderInput = z.infer<typeof gridLoaderInput>;
export type GridAuthContext = Pick<ResolvedAuthSession, 'db' | 'user'>;

function currentServerRequest() {
  const request = getStartContext({ throwIfNotFound: false })?.request;
  if (!(request instanceof Request)) throw new Error('Grid loader request context unavailable.');
  return request;
}

async function requireGridAuth() {
  const request = currentServerRequest();
  const { resolveAuthenticatedSession } = await import('./auth-session');
  const auth = await resolveAuthenticatedSession(request);
  if (!auth) throw new Error('Authentication required.');
  return auth;
}

export async function loadGridListForAuthenticatedUser(auth: GridAuthContext) {
  return listGrids(auth.db, auth.user.id);
}

export async function loadGridBuilderDataForAuthenticatedUser(auth: GridAuthContext, input: GridLoaderInput) {
  if (!isCombatElement(input.element)) throw new Error('Invalid grid element.');

  const [grids, detail] = await Promise.all([
    listGrids(auth.db, auth.user.id, input.element),
    getGrid(auth.db, auth.user.id, input.element, input.gridId)
  ]);
  return { grids, detail };
}

export async function loadGridBuilderInventoryForAuthenticatedUser(auth: GridAuthContext) {
  const [weapons, summons] = await Promise.all([
    listAllWeaponsForRoster(auth.db, auth.user.id, { ownedOnly: true }),
    listAllSummonsForRoster(auth.db, auth.user.id, { ownedOnly: true })
  ]);
  return { weapons, summons };
}

export const loadGridList = createServerFn({ method: 'GET' }).handler(async () => {
  return loadGridListForAuthenticatedUser(await requireGridAuth());
});

export const loadGridBuilderData = createServerFn({ method: 'GET' })
  .validator(gridLoaderInput)
  .handler(async ({ data }) => {
    return loadGridBuilderDataForAuthenticatedUser(await requireGridAuth(), data);
  });

export const loadGridBuilderInventory = createServerFn({ method: 'GET' }).handler(async () => {
  return loadGridBuilderInventoryForAuthenticatedUser(await requireGridAuth());
});
