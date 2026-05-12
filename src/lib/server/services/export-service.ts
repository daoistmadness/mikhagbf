import { asc, eq } from 'drizzle-orm';
import type { AppDb } from '$lib/db';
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
  weaponCopies,
  weapons
} from '../../../../schema';
import { getRecurringTasks } from '$lib/server/recurring-tasks';

type CombatElement = Exclude<(typeof elements)[number], 'Any'>;

const combatElements: CombatElement[] = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'];

type GridWeaponRow = {
  gridId: number;
  slotType: typeof gridWeapons.$inferSelect.slotType;
  slotIndex: number;
  stars: number;
  weaponId: number;
  weapon: typeof weapons.$inferSelect;
};

type GridSummonRow = {
  gridId: number;
  slotType: typeof gridSummons.$inferSelect.slotType;
  slotIndex: number;
  stars: number;
  summon: typeof summons.$inferSelect;
};

function groupByGridId<T extends { gridId: number }>(rows: T[]) {
  const grouped = new Map<number, T[]>();
  for (const row of rows) {
    const list = grouped.get(row.gridId) ?? [];
    list.push(row);
    grouped.set(row.gridId, list);
  }
  return grouped;
}

function serializeGrid(
  grid: typeof grids.$inferSelect,
  gridWeaponRows: GridWeaponRow[],
  gridSummonRows: GridSummonRow[]
) {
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

export async function buildRosterExport(db: AppDb) {
  const [allCharacters, weaponRows, summonRows] = await Promise.all([
    db.select().from(characters),
    db.select({ weapon: weapons, copy: weaponCopies }).from(weapons).leftJoin(weaponCopies, eq(weapons.id, weaponCopies.weaponId)),
    db.select({ summon: summons, copy: summonCopies }).from(summons).leftJoin(summonCopies, eq(summons.id, summonCopies.summonId))
  ]);
  const recurringTasks = await getRecurringTasks(db, { frequency: 'all', includeDisabled: false });
  const recurringByFrequency = {
    daily: recurringTasks.filter((task) => task.frequency === 'daily'),
    weekly: recurringTasks.filter((task) => task.frequency === 'weekly'),
    monthly: recurringTasks.filter((task) => task.frequency === 'monthly')
  };

  const weaponsMap = new Map<number, any>();
  for (const row of weaponRows) {
    if (!weaponsMap.has(row.weapon.id)) {
      weaponsMap.set(row.weapon.id, {
        ...row.weapon,
        is_owned: false,
        total_copies: 0,
        copies: []
      });
    }
    if (row.copy) {
      const weapon = weaponsMap.get(row.weapon.id);
      weapon.copies.push({
        stars: row.copy.stars,
        quantity: row.copy.quantity,
        awakening_type: row.copy.awakeningType,
        awakening_level: row.copy.awakeningLevel,
        notes: row.copy.notes
      });
      weapon.total_copies += row.copy.quantity;
      weapon.is_owned = weapon.total_copies > 0;
    }
  }
  const aggregatedWeapons = Array.from(weaponsMap.values()).map((weapon) => ({
    ...weapon,
    copies: weapon.copies.sort((a: any, b: any) => b.stars - a.stars)
  }));

  const summonsMap = new Map<number, any>();
  for (const row of summonRows) {
    if (!summonsMap.has(row.summon.id)) {
      summonsMap.set(row.summon.id, {
        ...row.summon,
        is_owned: false,
        total_copies: 0,
        copies: []
      });
    }
    if (row.copy) {
      const summon = summonsMap.get(row.summon.id);
      summon.copies.push({
        stars: row.copy.stars,
        quantity: row.copy.quantity,
        notes: row.copy.notes
      });
      summon.total_copies += row.copy.quantity;
      summon.is_owned = summon.total_copies > 0;
    }
  }
  const aggregatedSummons = Array.from(summonsMap.values()).map((summon) => ({
    ...summon,
    copies: summon.copies.sort((a: any, b: any) => b.stars - a.stars)
  }));

  const [gridRows, allGridWeaponRows, allGridSummonRows] = await Promise.all([
    db.select().from(grids).orderBy(asc(grids.element), asc(grids.name)),
    db
      .select({
        gridId: gridWeapons.gridId,
        slotType: gridWeapons.slotType,
        slotIndex: gridWeapons.slotIndex,
        stars: gridWeapons.stars,
        weaponId: gridWeapons.weaponId,
        weapon: weapons
      })
      .from(gridWeapons)
      .innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id))
      .orderBy(gridWeapons.gridId, gridWeapons.slotType, gridWeapons.slotIndex),
    db
      .select({
        gridId: gridSummons.gridId,
        slotType: gridSummons.slotType,
        slotIndex: gridSummons.slotIndex,
        stars: gridSummons.stars,
        summon: summons
      })
      .from(gridSummons)
      .innerJoin(summons, eq(gridSummons.summonId, summons.id))
      .orderBy(gridSummons.gridId, gridSummons.slotType, gridSummons.slotIndex)
  ]);

  const gridWeaponsByGridId = groupByGridId(allGridWeaponRows);
  const gridSummonsByGridId = groupByGridId(allGridSummonRows);
  const serializedGrids = gridRows.map((grid) =>
    serializeGrid(grid, gridWeaponsByGridId.get(grid.id) ?? [], gridSummonsByGridId.get(grid.id) ?? [])
  );
  const gridsByElement = Object.fromEntries(combatElements.map((element) => [element, []])) as unknown as Record<CombatElement, any[]>;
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
          skills: Array.isArray(row.team.mcSkills) ? row.team.mcSkills.map((skill) => String(skill).trim()).filter(Boolean) : [],
          notes: row.team.mcNotes,
          mainhand_note: row.team.mainhandNote
        },
        characters: [] as any[],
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
      team.characters.push({
        slot_index: row.slotIndex,
        position: row.slotIndex <= 2 ? 'frontline' : 'backline',
        character_id: row.character.id,
        character_name: row.character.name,
        element: row.character.element,
        is_essential: Boolean(row.isEssential)
      });
    }
  }

  const exportedTeams = Array.from(teamsMap.values()).map((team) => {
    team.characters.sort((a: any, b: any) => a.slot_index - b.slot_index);
    const frontlineCount = team.characters.filter((character: any) => character.position === 'frontline').length;
    const backlineCount = team.characters.filter((character: any) => character.position === 'backline').length;
    const hasCharacters = frontlineCount + backlineCount > 0;
    const hasGrid = Boolean(team.linked_grid);
    const gridMatchesElement = hasGrid && team.linked_grid.element === team.element;
    const hasMcClass = Boolean(team.mc.class && team.mc.class.trim());
    const hasMcSkills = Array.isArray(team.mc.skills) && team.mc.skills.filter(Boolean).length > 0;
    const isComplete = hasGrid && gridMatchesElement && hasCharacters && hasMcClass && hasMcSkills;
    const missing_setup: string[] = [];

    if (!hasGrid) missing_setup.push('Missing linked grid');
    else if (!gridMatchesElement) missing_setup.push('Linked grid element does not match team element');
    if (!hasCharacters) missing_setup.push('No assigned characters');
    if (!hasMcClass) missing_setup.push('Missing MC class');
    if (!hasMcSkills) missing_setup.push('Missing MC skills');

    return {
      ...team,
      is_complete: isComplete,
      missing_setup
    };
  });

  const teamsByElement = Object.fromEntries(combatElements.map((element) => [element, []])) as unknown as Record<CombatElement, any[]>;
  for (const team of exportedTeams) {
    if (team.element in teamsByElement) teamsByElement[team.element as CombatElement].push(team);
  }

  for (const grid of serializedGrids) {
    const linkedTeams = exportedTeams.filter((team) => team.grid_id === grid.id);
    (grid as any).linked_teams = linkedTeams.map((team) => ({ id: team.id, name: team.name }));
    (grid as any).linked_team_count = linkedTeams.length;
    (grid as any).mainhand = grid.weapons.mainhand[0] ?? null;
  }

  const incompleteTeamsCount = exportedTeams.filter((team) => !team.is_complete).length;
  const emptyGridsCount = serializedGrids.filter((grid) =>
    grid.weapons.mainhand.length === 0 &&
    grid.weapons.basic.length === 0 &&
    grid.summons.main.length === 0
  ).length;
  const overallStatus = incompleteTeamsCount > 0 || emptyGridsCount > 0 ? 'Needs Setup' : 'Ready';

  const readiness_summary = {
    overall_status: overallStatus,
    incomplete_teams_count: incompleteTeamsCount,
    empty_grids_count: emptyGridsCount,
    ai_export_checks: [
      { key: 'ownedCharacters', label: 'Has owned characters', ready: allCharacters.some((character) => character.isOwned) },
      { key: 'weaponCopyStates', label: 'Has weapon copy states', ready: weaponRows.filter((row) => row.copy).length > 0 },
      { key: 'summonCopyStates', label: 'Has summon copy states', ready: summonRows.filter((row) => row.copy).length > 0 },
      { key: 'grids', label: 'Has at least one grid', ready: gridRows.length > 0 },
      { key: 'teams', label: 'Has at least one team', ready: exportedTeams.length > 0 },
      { key: 'allTeamsComplete', label: 'All teams are completely set up', ready: incompleteTeamsCount === 0 }
    ]
  };

  return {
    meta: {
      schema_version: '1.0.0',
      export_type: 'Full Roster and Tactics',
      generated_at: new Date().toISOString(),
      notes: "This payload contains the player's exact owned roster and their tactical setups (grids and teams). Do not assume unowned characters/weapons/summons are usable. Teams with is_complete=false should not be suggested without mentioning their missing components.",
      total_characters: allCharacters.length,
      total_owned_weapons: aggregatedWeapons.filter((weapon) => weapon.is_owned).length,
      total_owned_summons: aggregatedSummons.filter((summon) => summon.is_owned).length
    },
    characters: allCharacters,
    weapons: aggregatedWeapons,
    summons: aggregatedSummons,
    grids: gridsByElement,
    teams: teamsByElement,
    readiness_summary,
    recurring_tasks: {
      generated_at: Date.now(),
      daily: recurringByFrequency.daily,
      weekly: recurringByFrequency.weekly,
      monthly: recurringByFrequency.monthly,
      summary: {
        daily_completed: recurringByFrequency.daily.filter((task) => task.status.is_completed).length,
        daily_total: recurringByFrequency.daily.length,
        weekly_completed: recurringByFrequency.weekly.filter((task) => task.status.is_completed).length,
        weekly_total: recurringByFrequency.weekly.length,
        monthly_completed: recurringByFrequency.monthly.filter((task) => task.status.is_completed).length,
        monthly_total: recurringByFrequency.monthly.length
      }
    },
    summary: {
      grand_characters: allCharacters.filter((character) => character.version === 'Grand').map((character) => character.name),
      eternals: allCharacters.filter((character) => character.version === 'Eternal').map((character) => character.name),
      evokers: allCharacters.filter((character) => character.version === 'Evoker').map((character) => character.name),
      providence_summons: aggregatedSummons
        .filter((summon) => summon.series === 'Providence' && summon.is_owned)
        .map((summon) => summon.name),
      highlander_ready: highlanderReady,
      highlander_ready_grids: highlanderReadyGrids,
      revans_weapons: aggregatedWeapons
        .filter((weapon) => weapon.series === 'Revans' && weapon.is_owned)
        .map((weapon) => weapon.name)
    }
  };
}
