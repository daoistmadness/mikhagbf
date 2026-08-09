import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { characters, elements, grids, gridWeapons, teamCharacterSlotRoles, teamCharacters, teams, teamTypes, weapons } from '../../../../schema';

type Element = (typeof elements)[number];
type TeamType = (typeof teamTypes)[number];
type TeamCharacterSlotRole = (typeof teamCharacterSlotRoles)[number];

type TeamCharacterPayload = {
  characterId?: number | null;
  slotIndex?: number;
  isEssential?: boolean;
  slotRole?: string;
};

type TeamPayload = {
  id?: number;
  name?: string;
  element?: Element;
  type?: TeamType;
  mc_class?: string;
  mc_skills?: string[];
  mc_notes?: string;
  mainhand_note?: string;
  grid_id?: number | null;
  notes?: string;
  characters?: TeamCharacterPayload[];
};

function isValidElement(value: unknown): value is Element {
  return typeof value === 'string' && elements.includes(value as Element) && value !== 'Any';
}

function isValidTeamType(value: unknown): value is TeamType {
  return typeof value === 'string' && teamTypes.includes(value as TeamType);
}

function normalizeSlotRole(value: unknown): TeamCharacterSlotRole | null {
  if (value === undefined || value === null || value === '') return 'Standard';
  if (typeof value !== 'string' || !teamCharacterSlotRoles.includes(value as any)) return null;
  return value as TeamCharacterSlotRole;
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

function normalizeSkills(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 4).map((skill) => String(skill ?? '').trim());
}

async function assertMatchingGrid(db: ReturnType<typeof getDb>, userId: string, gridId: number | null | undefined, element: Element): Promise<Response | null> {
  if (gridId === null || gridId === undefined) return apiError(400, 'VALIDATION_ERROR', 'A team must link to a grid.');
  if (!Number.isInteger(gridId) || gridId <= 0) return apiError(400, 'VALIDATION_ERROR', '"grid_id" must be a positive integer.');

  const gridRows = await db.select().from(grids).where(and(eq(grids.userId, userId), eq(grids.id, gridId))).limit(1);
  const grid = gridRows[0];
  if (!grid) return apiError(404, 'NOT_FOUND', 'Grid not found.');
  if (grid.element !== element) return apiError(400, 'VALIDATION_ERROR', 'Linked grid must match the team element.');
  return null;
}

async function replaceTeamCharacters(
  db: ReturnType<typeof getDb>,
  teamId: number,
  slots: TeamCharacterPayload[] | undefined
): Promise<Response | null> {
  if (!slots) return null;

  const normalized = [] as (typeof teamCharacters.$inferInsert)[];
  for (const slot of slots) {
    if (slot.characterId === null || slot.characterId === undefined) continue;
    const slotRole = normalizeSlotRole(slot.slotRole);
    normalized.push({
      teamId,
      characterId: Number(slot.characterId),
      slotIndex: Number(slot.slotIndex),
      isEssential: Boolean(slot.isEssential),
      slotRole: slotRole ?? undefined
    });
  }
  const invalidSlotRole = normalized.some((slot) => slot.slotRole === undefined);
  if (invalidSlotRole) return apiError(400, 'VALIDATION_ERROR', '"slotRole" must be Standard, Sacrifice, or Swap Target.');

  const seenSlots = new Set<number>();
  const seenCharacters = new Set<number>();
  for (const slot of normalized) {
    if (!Number.isInteger(slot.characterId) || slot.characterId <= 0) {
      return apiError(400, 'VALIDATION_ERROR', 'Character ids must be positive integers.');
    }
    if (!Number.isInteger(slot.slotIndex) || slot.slotIndex < 0 || slot.slotIndex > 4) {
      return apiError(400, 'VALIDATION_ERROR', 'Team character slots must be between 0 and 4.');
    }
    if (seenSlots.has(slot.slotIndex)) return apiError(400, 'VALIDATION_ERROR', 'Each slot can only contain one character.');
    if (seenCharacters.has(slot.characterId)) {
      return apiError(400, 'VALIDATION_ERROR', 'A character cannot be assigned twice to the same team.');
    }
    seenSlots.add(slot.slotIndex);
    seenCharacters.add(slot.characterId);
  }

  if (normalized.length > 0) {
    const existing = await db
      .select({ id: characters.id })
      .from(characters)
      .where(inArray(characters.id, normalized.map((slot) => slot.characterId)));
    if (existing.length !== normalized.length) return apiError(404, 'NOT_FOUND', 'One or more characters were not found.');
  }

  await db.delete(teamCharacters).where(eq(teamCharacters.teamId, teamId));
  if (normalized.length > 0) await db.insert(teamCharacters).values(normalized);
  return null;
}

async function getTeams(db: ReturnType<typeof getDb>, userId: string, element?: string | null) {
  const rows = await db
    .select({
      team: teams,
      grid: grids,
      character: characters,
      slotIndex: teamCharacters.slotIndex,
      isEssential: teamCharacters.isEssential,
      slotRole: teamCharacters.slotRole
    })
    .from(teams)
    .leftJoin(grids, and(eq(teams.gridId, grids.id), eq(grids.userId, userId)))
    .leftJoin(teamCharacters, eq(teams.id, teamCharacters.teamId))
    .leftJoin(characters, eq(teamCharacters.characterId, characters.id))
    .where(element && element !== 'All' ? and(eq(teams.userId, userId), eq(teams.element, element as Element)) : eq(teams.userId, userId))
    .orderBy(asc(teams.element), asc(teams.name), asc(teamCharacters.slotIndex));

  const teamMap = new Map<number, any>();
  for (const row of rows) {
    if (!teamMap.has(row.team.id)) {
      let highlanderReady = false;
      if (row.grid) {
        const weaponRows = await db
          .select({ weaponId: gridWeapons.weaponId, eligible: weapons.isHighlanderEligible })
          .from(gridWeapons)
          .innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id))
          .where(and(eq(gridWeapons.gridId, row.grid.id), sql`${gridWeapons.slotType} IN ('basic', 'extra')`));
        const ids = weaponRows.map((weapon) => weapon.weaponId);
        highlanderReady = ids.length > 0 && new Set(ids).size === ids.length && weaponRows.every((weapon) => weapon.eligible);
      }

      teamMap.set(row.team.id, {
        ...row.team,
        grid: row.grid
          ? {
              id: row.grid.id,
              name: row.grid.name,
              element: row.grid.element,
              category: row.grid.category,
              highlanderReady
            }
          : null,
        characters: []
      });
    }

    if (row.character && row.slotIndex !== null) {
      teamMap.get(row.team.id).characters.push({
        slotIndex: row.slotIndex,
        isEssential: row.isEssential,
        slotRole: row.slotRole ?? 'Standard',
        character: row.character
      });
    }
  }

  return Array.from(teamMap.values());
}

export const GET: RequestHandler = async ({ url, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const element = url.searchParams.get('element');
  if (element && element !== 'All' && !isValidElement(element)) return apiError(400, 'VALIDATION_ERROR', 'Invalid element filter.');

  const userId = locals.user!.id;
  return json({ data: await getTeams(getDb(env), userId, element) });
};

export const POST: RequestHandler = async ({ request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const payload = await readJson<TeamPayload>(request);
  if (!payload) return apiError(400, 'VALIDATION_ERROR', 'Invalid JSON body.');

  const name = payload.name?.trim();
  if (!name) return apiError(400, 'VALIDATION_ERROR', '"name" is required.');
  if (!isValidElement(payload.element)) return apiError(400, 'VALIDATION_ERROR', '"element" must be a combat element.');
  if (!isValidTeamType(payload.type)) return apiError(400, 'VALIDATION_ERROR', '"type" must be FA, Manual, Burst, or OTK.');

  const db = getDb(env);
  const userId = locals.user!.id;
  const gridValidation = await assertMatchingGrid(db, userId, payload.grid_id, payload.element);
  if (gridValidation) return gridValidation;

  const inserted = await db
    .insert(teams)
    .values({
      userId,
      name,
      element: payload.element,
      type: payload.type,
      mcClass: payload.mc_class?.trim() ?? '',
      mcSkills: normalizeSkills(payload.mc_skills),
      mcNotes: payload.mc_notes?.trim() ?? '',
      mainhandNote: payload.mainhand_note?.trim() ?? '',
      gridId: payload.grid_id ?? null,
      notes: payload.notes?.trim() ?? '',
      updatedAt: Date.now()
    })
    .returning();

  const characterValidation = await replaceTeamCharacters(db, inserted[0].id, payload.characters);
  if (characterValidation) return characterValidation;

  return json({ data: (await getTeams(db, userId)).find((team) => team.id === inserted[0].id) }, { status: 201 });
};

export const PUT: RequestHandler = async ({ request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const payload = await readJson<TeamPayload>(request);
  if (!payload || typeof payload.id !== 'number' || !Number.isInteger(payload.id) || payload.id <= 0) {
    return apiError(400, 'VALIDATION_ERROR', '"id" is required and must be a positive integer.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  const existingRows = await db.select().from(teams).where(and(eq(teams.userId, userId), eq(teams.id, payload.id))).limit(1);
  const existing = existingRows[0];
  if (!existing) return apiError(404, 'NOT_FOUND', 'Team not found.');

  const nextElement = payload.element ?? existing.element;
  if (!isValidElement(nextElement)) return apiError(400, 'VALIDATION_ERROR', '"element" must be a combat element.');
  if (payload.type !== undefined && !isValidTeamType(payload.type)) {
    return apiError(400, 'VALIDATION_ERROR', '"type" must be FA, Manual, Burst, or OTK.');
  }

  const nextGridId = payload.grid_id !== undefined ? payload.grid_id : existing.gridId;
  const gridValidation = await assertMatchingGrid(db, userId, nextGridId, nextElement);
  if (gridValidation) return gridValidation;

  const updates: Partial<typeof teams.$inferInsert> = { updatedAt: Date.now() };
  if (payload.name !== undefined) {
    const name = payload.name.trim();
    if (!name) return apiError(400, 'VALIDATION_ERROR', '"name" must not be empty.');
    updates.name = name;
  }
  if (payload.element !== undefined) updates.element = nextElement;
  if (payload.type !== undefined) updates.type = payload.type;
  if (payload.mc_class !== undefined) updates.mcClass = payload.mc_class.trim();
  if (payload.mc_skills !== undefined) updates.mcSkills = normalizeSkills(payload.mc_skills);
  if (payload.mc_notes !== undefined) updates.mcNotes = payload.mc_notes.trim();
  if (payload.mainhand_note !== undefined) updates.mainhandNote = payload.mainhand_note.trim();
  if (payload.grid_id !== undefined) updates.gridId = payload.grid_id;
  if (payload.notes !== undefined) updates.notes = payload.notes.trim();

  await db.update(teams).set(updates).where(eq(teams.id, payload.id));
  const characterValidation = await replaceTeamCharacters(db, payload.id, payload.characters);
  if (characterValidation) return characterValidation;

  return json({ data: (await getTeams(db, userId)).find((team) => team.id === payload.id) });
};

export const DELETE: RequestHandler = async ({ request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const payload = await readJson<{ id?: number }>(request);
  if (!payload || typeof payload.id !== 'number' || !Number.isInteger(payload.id) || payload.id <= 0) {
    return apiError(400, 'VALIDATION_ERROR', '"id" is required and must be a positive integer.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  const deleted = await db.delete(teams).where(and(eq(teams.userId, userId), eq(teams.id, payload.id))).returning({ id: teams.id });
  if (deleted.length === 0) return apiError(404, 'NOT_FOUND', 'Team not found.');

  return json({ data: { id: deleted[0].id } });
};
