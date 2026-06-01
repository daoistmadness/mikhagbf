import { and, asc, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { elements, grids, gridSummons, gridWeapons, teams, weapons } from '../../../../schema';

type Element = (typeof elements)[number];

type GridPayload = {
  name?: string;
  element?: Element;
  category?: string;
  highlanderEnabled?: boolean;
  highlanderReason?: string | null;
};

function isValidElement(value: unknown): value is Element {
  return typeof value === 'string' && elements.includes(value as Element) && value !== 'Any';
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function summarizeGrid(db: ReturnType<typeof getDb>, userId: string, grid: typeof grids.$inferSelect) {
  const [weaponRows, summonRows, linkedTeams] = await Promise.all([
    db
      .select({ weaponId: gridWeapons.weaponId, eligible: weapons.isHighlanderEligible, slotType: gridWeapons.slotType })
      .from(gridWeapons)
      .innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id))
      .where(eq(gridWeapons.gridId, grid.id)),
    db.select({ id: gridSummons.id }).from(gridSummons).where(eq(gridSummons.gridId, grid.id)),
    db.select({ id: teams.id }).from(teams).where(and(eq(teams.userId, userId), eq(teams.gridId, grid.id)))
  ]);

  const highlanderRows = weaponRows.filter((row) => row.slotType === 'basic' || row.slotType === 'extra');
  const highlanderIds = highlanderRows.map((row) => row.weaponId);
  const highlanderReady =
    highlanderIds.length > 0 &&
    new Set(highlanderIds).size === highlanderIds.length &&
    highlanderRows.every((row) => row.eligible);

  return {
    id: grid.id,
    name: grid.name,
    element: grid.element,
    category: grid.category,
    highlanderEnabled: grid.highlanderEnabled,
    highlanderReason: grid.highlanderReason,
    createdAt: grid.createdAt,
    updatedAt: grid.updatedAt,
    weaponCount: weaponRows.length,
    summonCount: summonRows.length,
    highlanderReady,
    teamCount: linkedTeams.length
  };
}

export const GET: RequestHandler = async ({ url, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const element = url.searchParams.get('element');
  if (element && !isValidElement(element)) return apiError(400, 'VALIDATION_ERROR', 'Invalid element filter.');

  const db = getDb(env);
  const userId = locals.user!.id;
  const rows = await db
    .select()
    .from(grids)
    .where(element ? and(eq(grids.userId, userId), eq(grids.element, element as Element)) : eq(grids.userId, userId))
    .orderBy(asc(grids.element), asc(grids.name));

  const data = await Promise.all(rows.map((grid) => summarizeGrid(db, userId, grid)));
  return json({ data });
};

export const POST: RequestHandler = async ({ request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const payload = await readJson<GridPayload>(request);
  if (!payload) return apiError(400, 'VALIDATION_ERROR', 'Invalid JSON body.');
  if (!isValidElement(payload.element)) return apiError(400, 'VALIDATION_ERROR', '"element" must be a combat element.');

  const name = payload.name?.trim() || `${payload.element} Grid`;
  const category = payload.category?.trim() ?? '';
  const highlanderEnabled = payload.highlanderEnabled ?? false;
  const highlanderReason = payload.highlanderReason?.trim() || null;
  const now = Date.now();

  const db = getDb(env);
  const userId = locals.user!.id;
  const created = await db
    .insert(grids)
    .values({
      userId,
      name,
      element: payload.element,
      category,
      highlanderEnabled,
      highlanderReason,
      updatedAt: now
    })
    .returning();

  return json({ data: await summarizeGrid(db, userId, created[0]) }, { status: 201 });
};
