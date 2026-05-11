import { asc, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import {
  characters,
  elements,
  grids,
  gridSummons,
  gridWeapons,
  summons,
  summonCopies,
  teamCharacters,
  teams,
  weapons,
  weaponCopies
} from '../../../../../schema';

type CombatElement = Exclude<(typeof elements)[number], 'Any'>;

const combatElements: CombatElement[] = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'];

async function serializeGrid(db: ReturnType<typeof getDb>, grid: typeof grids.$inferSelect) {
  const [gridWeaponRows, gridSummonRows] = await Promise.all([
    db
      .select({
        slotType: gridWeapons.slotType,
        slotIndex: gridWeapons.slotIndex,
        stars: gridWeapons.stars,
        weaponId: gridWeapons.weaponId,
        weapon: weapons
      })
      .from(gridWeapons)
      .innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id))
      .where(eq(gridWeapons.gridId, grid.id))
      .orderBy(gridWeapons.slotType, gridWeapons.slotIndex),
    db
      .select({
        slotType: gridSummons.slotType,
        slotIndex: gridSummons.slotIndex,
        stars: gridSummons.stars,
        summon: summons
      })
      .from(gridSummons)
      .innerJoin(summons, eq(gridSummons.summonId, summons.id))
      .where(eq(gridSummons.gridId, grid.id))
      .orderBy(gridSummons.slotType, gridSummons.slotIndex)
  ]);

  const weaponsBySlot = {
    mainhand: gridWeaponRows
      .filter((row) => row.slotType === 'mainhand')
      .map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, weapon: row.weapon })),
    basic: gridWeaponRows
      .filter((row) => row.slotType === 'basic')
      .map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, weapon: row.weapon })),
    extra: gridWeaponRows
      .filter((row) => row.slotType === 'extra')
      .map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, weapon: row.weapon }))
  };

  const summonsBySlot = {
    main: gridSummonRows
      .filter((row) => row.slotType === 'main')
      .map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, summon: row.summon })),
    friend: gridSummonRows
      .filter((row) => row.slotType === 'friend')
      .map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, summon: row.summon })),
    sub: gridSummonRows
      .filter((row) => row.slotType === 'sub')
      .map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, summon: row.summon })),
    sub_aura: gridSummonRows
      .filter((row) => row.slotType === 'sub_aura')
      .map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, summon: row.summon }))
  };

  const highlanderRows = gridWeaponRows.filter((row) => row.slotType === 'basic' || row.slotType === 'extra');
  const highlanderIds = highlanderRows.map((row) => row.weaponId);
  const highlanderReady =
    highlanderIds.length > 0 &&
    new Set(highlanderIds).size === highlanderIds.length &&
    highlanderRows.every((row) => row.weapon.isHighlanderEligible);

  return {
    id: grid.id,
    name: grid.name,
    element: grid.element,
    category: grid.category,
    created_at: grid.createdAt,
    updated_at: grid.updatedAt,
    highlander_ready: highlanderReady,
    weapons: weaponsBySlot,
    summons: summonsBySlot
  };
}

export const GET: RequestHandler = async ({ platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const db = getDb(env);

  // Fetch all core data with copies
  const [allCharacters, weaponRows, summonRows] = await Promise.all([
    db.select().from(characters),
    db.select({ weapon: weapons, copy: weaponCopies }).from(weapons).leftJoin(weaponCopies, eq(weapons.id, weaponCopies.weaponId)),
    db.select({ summon: summons, copy: summonCopies }).from(summons).leftJoin(summonCopies, eq(summons.id, summonCopies.summonId))
  ]);

  // Group Weapons
  const weaponsMap = new Map<number, any>();
  for (const row of weaponRows) {
    if (!weaponsMap.has(row.weapon.id)) {
      weaponsMap.set(row.weapon.id, { 
        ...row.weapon, 
        owned: false,
        copies: [] 
      });
    }
    if (row.copy) {
      const w = weaponsMap.get(row.weapon.id);
      w.copies.push(row.copy);
      w.owned = true;
    }
  }
  const aggregatedWeapons = Array.from(weaponsMap.values());

  // Group Summons
  const summonsMap = new Map<number, any>();
  for (const row of summonRows) {
    if (!summonsMap.has(row.summon.id)) {
      summonsMap.set(row.summon.id, { 
        ...row.summon, 
        owned: false,
        copies: [] 
      });
    }
    if (row.copy) {
      const s = summonsMap.get(row.summon.id);
      s.copies.push(row.copy);
      s.owned = true;
    }
  }
  const aggregatedSummons = Array.from(summonsMap.values());

  const gridRows = await db.select().from(grids).orderBy(asc(grids.element), asc(grids.name));
  const serializedGrids = await Promise.all(gridRows.map((grid) => serializeGrid(db, grid)));
  const gridsByElement = Object.fromEntries(combatElements.map((element) => [element, []])) as Record<CombatElement, any[]>;
  for (const grid of serializedGrids) {
    if (grid.element in gridsByElement) gridsByElement[grid.element as CombatElement].push(grid);
  }

  const highlanderReady = Array.from(
    new Set(serializedGrids.filter((grid) => grid.highlander_ready).map((grid) => grid.element as CombatElement))
  );
  const highlanderReadyGrids = serializedGrids
    .filter((grid) => grid.highlander_ready)
    .map((grid) => ({ id: grid.id, name: grid.name, element: grid.element }));

  const teamRows = await db
    .select({
      team: teams,
      grid: grids,
      character: characters,
      slotIndex: teamCharacters.slotIndex,
      isEssential: teamCharacters.isEssential
    })
    .from(teams)
    .leftJoin(grids, eq(teams.gridId, grids.id))
    .leftJoin(teamCharacters, eq(teams.id, teamCharacters.teamId))
    .leftJoin(characters, eq(teamCharacters.characterId, characters.id))
    .orderBy(teams.element, teams.name, teamCharacters.slotIndex);

  const teamsMap = new Map<number, any>();
  for (const row of teamRows) {
    if (!teamsMap.has(row.team.id)) {
      teamsMap.set(row.team.id, {
        name: row.team.name,
        element: row.team.element,
        type: row.team.type,
        mc: {
          class: row.team.mcClass,
          skills: Array.isArray(row.team.mcSkills) ? row.team.mcSkills : []
        },
        frontline: [] as string[],
        backline: [] as string[],
        essential: [] as string[],
        grid_id: row.team.gridId,
        linked_grid_id: row.team.gridId,
        linked_grid: row.grid
          ? {
              id: row.grid.id,
              name: row.grid.name,
              element: row.grid.element,
              category: row.grid.category
            }
          : null,
        notes: row.team.notes
      });
    }

    if (row.character && row.slotIndex !== null) {
      const team = teamsMap.get(row.team.id);
      if (row.slotIndex <= 2) team.frontline[row.slotIndex] = row.character.name;
      else team.backline[row.slotIndex - 3] = row.character.name;
      if (row.isEssential) team.essential.push(row.character.name);
    }
  }

  const exportedTeams = Array.from(teamsMap.values()).map((team) => ({
    ...team,
    frontline: team.frontline.filter(Boolean),
    backline: team.backline.filter(Boolean)
  }));

  return json({
    meta: {
      exported_at: new Date().toISOString(),
      total_characters: allCharacters.length,
      total_owned_weapons: aggregatedWeapons.filter(w => w.owned).length,
      total_owned_summons: aggregatedSummons.filter(s => s.owned).length
    },
    characters: allCharacters,
    weapons: aggregatedWeapons,
    summons: aggregatedSummons,
    grids: gridsByElement,
    teams: exportedTeams,
    summary: {
      grand_characters: allCharacters.filter((c) => c.version === 'Grand').map((c) => c.name),
      eternals: allCharacters.filter((c) => c.version === 'Eternal').map((c) => c.name),
      evokers: allCharacters.filter((c) => c.version === 'Evoker').map((c) => c.name),
      providence_summons: aggregatedSummons
        .filter((s) => s.series === 'Providence' && s.owned)
        .map((s) => s.name),
      highlander_ready: highlanderReady,
      highlander_ready_grids: highlanderReadyGrids,
      revans_weapons: aggregatedWeapons
        .filter((w) => w.series === 'Revans' && w.owned)
        .map((w) => w.name)
    }
  });
};
