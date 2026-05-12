import { asc } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import {
  characters,
  elements,
  grids,
  gridSummons,
  gridWeapons,
  summonCopies,
  summons,
  teamCharacters,
  teams,
  weaponCopies,
  weapons
} from '../../../../schema';
import { getRecurringTasks } from '$lib/server/recurring-tasks';

const combatElements = elements.filter((element) => element !== 'Any');

type CombatElement = (typeof combatElements)[number];
type ReadinessState = 'Ready' | 'Needs Setup' | 'Incomplete' | 'Warning';

function copyKey(itemId: number, stars: number) {
  return `${itemId}:${stars}`;
}

function isHighlanderRelevant(name: string, category: string) {
  return /caim|highlander/i.test(`${name} ${category}`);
}

function stateFromWarnings(warnings: any[], setupWarnings: any[], hasGrid: boolean, hasTeam: boolean): ReadinessState {
  if (warnings.length > 0) return 'Warning';
  if (!hasGrid || !hasTeam) return 'Incomplete';
  if (setupWarnings.length > 0) return 'Needs Setup';
  return 'Ready';
}

export const GET: RequestHandler = async ({ platform }) => {
  const env = platform?.env;
  if (!env?.DB) return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });

  const db = getDb(env);
  const [
    characterRows,
    weaponRows,
    weaponCopyRows,
    summonRows,
    summonCopyRows,
    gridRows,
    gridWeaponRows,
    gridSummonRows,
    teamRows,
    teamCharacterRows
  ] = await Promise.all([
    db.select().from(characters),
    db.select().from(weapons),
    db.select().from(weaponCopies),
    db.select().from(summons),
    db.select().from(summonCopies),
    db.select().from(grids).orderBy(asc(grids.element), asc(grids.name)),
    db.select().from(gridWeapons),
    db.select().from(gridSummons),
    db.select().from(teams).orderBy(asc(teams.element), asc(teams.name)),
    db.select().from(teamCharacters)
  ]);
  const recurringTasks = await getRecurringTasks(db, { frequency: 'all', includeDisabled: false });

  const weaponsById = new Map(weaponRows.map((weapon) => [weapon.id, weapon]));
  const summonsById = new Map(summonRows.map((summon) => [summon.id, summon]));
  const gridsById = new Map(gridRows.map((grid) => [grid.id, grid]));
  const weaponCopySet = new Set(weaponCopyRows.map((copy) => copyKey(copy.weaponId, copy.stars)));
  const summonCopySet = new Set(summonCopyRows.map((copy) => copyKey(copy.summonId, copy.stars)));

  const weaponCopyCountsByElement = new Map<string, number>();
  for (const copy of weaponCopyRows) {
    const weapon = weaponsById.get(copy.weaponId);
    if (!weapon) continue;
    weaponCopyCountsByElement.set(weapon.element, (weaponCopyCountsByElement.get(weapon.element) ?? 0) + copy.quantity);
  }

  const summonCopyCountsByElement = new Map<string, number>();
  for (const copy of summonCopyRows) {
    const summon = summonsById.get(copy.summonId);
    if (!summon) continue;
    summonCopyCountsByElement.set(summon.element, (summonCopyCountsByElement.get(summon.element) ?? 0) + copy.quantity);
  }

  const teamCharacterCounts = new Map<number, number>();
  for (const slot of teamCharacterRows) {
    teamCharacterCounts.set(slot.teamId, (teamCharacterCounts.get(slot.teamId) ?? 0) + 1);
  }

  const gridWeaponSlots = new Map<number, typeof gridWeaponRows>();
  for (const slot of gridWeaponRows) {
    const slots = gridWeaponSlots.get(slot.gridId) ?? [];
    slots.push(slot);
    gridWeaponSlots.set(slot.gridId, slots);
  }

  const gridSummonSlots = new Map<number, typeof gridSummonRows>();
  for (const slot of gridSummonRows) {
    const slots = gridSummonSlots.get(slot.gridId) ?? [];
    slots.push(slot);
    gridSummonSlots.set(slot.gridId, slots);
  }

  const teamsByElement = new Map<string, typeof teamRows>();
  for (const team of teamRows) {
    const list = teamsByElement.get(team.element) ?? [];
    list.push(team);
    teamsByElement.set(team.element, list);
  }

  const gridsByElement = new Map<string, typeof gridRows>();
  for (const grid of gridRows) {
    const list = gridsByElement.get(grid.element) ?? [];
    list.push(grid);
    gridsByElement.set(grid.element, list);
  }

  const elementReadinessRaw = combatElements.map((element) => {
    const elementGrids = gridsByElement.get(element) ?? [];
    const elementTeams = teamsByElement.get(element) ?? [];
    const warnings: { message: string, fixHref?: string }[] = [];
    const setupWarnings: { message: string, fixHref?: string }[] = [];

    const gridSummaries = elementGrids.map((grid) => {
      const weaponSlots = gridWeaponSlots.get(grid.id) ?? [];
      const summonSlots = gridSummonSlots.get(grid.id) ?? [];
      const highlanderSlots = weaponSlots.filter((slot) => slot.slotType === 'basic' || slot.slotType === 'extra');
      const duplicateIds = new Set<number>();
      const seenIds = new Set<number>();
      let hasIneligibleHighlanderWeapon = false;

      for (const slot of highlanderSlots) {
        if (seenIds.has(slot.weaponId)) duplicateIds.add(slot.weaponId);
        seenIds.add(slot.weaponId);
        if (!weaponsById.get(slot.weaponId)?.isHighlanderEligible) hasIneligibleHighlanderWeapon = true;
      }

      const missingWeaponCopies = weaponSlots
        .filter((slot) => !weaponCopySet.has(copyKey(slot.weaponId, slot.stars)))
        .map((slot) => weaponsById.get(slot.weaponId)?.name ?? `Weapon ${slot.weaponId}`);
      const missingSummonCopies = summonSlots
        .filter((slot) => !summonCopySet.has(copyKey(slot.summonId, slot.stars)))
        .map((slot) => summonsById.get(slot.summonId)?.name ?? `Summon ${slot.summonId}`);
      const duplicateNames = Array.from(duplicateIds).map((id) => weaponsById.get(id)?.name ?? `Weapon ${id}`);
      const highlanderRelevant = isHighlanderRelevant(grid.name, grid.category);
      const highlanderValid = highlanderSlots.length > 0 && duplicateIds.size === 0 && !hasIneligibleHighlanderWeapon;
      const gridWarnings: string[] = [];

      if (weaponSlots.length === 0) gridWarnings.push(`${grid.name} has no weapons assigned.`);
      if (summonSlots.length === 0) gridWarnings.push(`${grid.name} has no summons assigned.`);
      if (missingWeaponCopies.length > 0) gridWarnings.push(`${grid.name} uses weapon copy states that are not recorded: ${missingWeaponCopies.join(', ')}.`);
      if (missingSummonCopies.length > 0) gridWarnings.push(`${grid.name} uses summon copy states that are not recorded: ${missingSummonCopies.join(', ')}.`);
      if (highlanderRelevant && !highlanderValid) {
        if (duplicateNames.length > 0) gridWarnings.push(`${grid.name} has duplicate Highlander weapons: ${duplicateNames.join(', ')}.`);
        if (hasIneligibleHighlanderWeapon) gridWarnings.push(`${grid.name} includes weapons not marked Highlander eligible.`);
        if (highlanderSlots.length === 0) gridWarnings.push(`${grid.name} has no Highlander weapon slots filled.`);
      }

      const gridEditHref = `/grids/${grid.element}?grid_id=${grid.id}`;
      for (const warning of gridWarnings) {
        if (warning.includes('not recorded') || warning.includes('duplicate') || warning.includes('not marked')) warnings.push({ message: warning, fixHref: gridEditHref });
        else setupWarnings.push({ message: warning, fixHref: gridEditHref });
      }

      return {
        id: grid.id,
        name: grid.name,
        category: grid.category,
        editHref: `/grids/${grid.element}?grid_id=${grid.id}`,
        weaponCount: weaponSlots.length,
        summonCount: summonSlots.length,
        teamCount: teamRows.filter((team) => team.gridId === grid.id).length,
        highlanderRelevant,
        highlanderValid,
        duplicateHighlanderWeapons: duplicateNames,
        missingWeaponCopyStates: missingWeaponCopies,
        missingSummonCopyStates: missingSummonCopies,
        warnings: gridWarnings
      };
    });

    const teamSummaries = elementTeams.map((team) => {
      const linkedGrid = team.gridId ? gridsById.get(team.gridId) ?? null : null;
      const teamEditHref = `/teams?element=${team.element}&team_id=${team.id}`;
      const teamWarnings: string[] = [];
      const mcSkills = Array.isArray(team.mcSkills) ? team.mcSkills.filter(Boolean) : [];

      if (!team.gridId) teamWarnings.push(`${team.name} is not linked to a grid.`);
      if (team.gridId && !linkedGrid) teamWarnings.push(`${team.name} links to a missing grid.`);
      if (linkedGrid && linkedGrid.element !== team.element) teamWarnings.push(`${team.name} links to ${linkedGrid.name}, which is ${linkedGrid.element}.`);
      if (!team.mcClass.trim()) teamWarnings.push(`${team.name} has no MC class selected.`);
      if (mcSkills.length === 0) teamWarnings.push(`${team.name} has no MC skills selected.`);
      if ((teamCharacterCounts.get(team.id) ?? 0) === 0) teamWarnings.push(`${team.name} has no characters assigned.`);

      for (const warning of teamWarnings) {
        // "Missing linked grid = incomplete" -> incomplete means it goes to warnings (so state is 'Warning' or 'Incomplete')
        // Actually, the user asked to not make teams incomplete just because skill slot 4 is empty, which we are satisfying because mcSkills.filter(Boolean).length > 0 checks for AT LEAST ONE skill.
        if (warning.includes('not linked') || warning.includes('missing grid') || warning.includes('no characters assigned')) warnings.push({ message: warning, fixHref: teamEditHref });
        else if (warning.includes('which is') || warning.includes('no MC class') || warning.includes('no MC skills')) warnings.push({ message: warning, fixHref: teamEditHref });
        else setupWarnings.push({ message: warning, fixHref: teamEditHref });
      }

      return {
        id: team.id,
        name: team.name,
        type: team.type,
        editHref: `/teams?element=${team.element}&team_id=${team.id}`,
        gridId: team.gridId,
        linkedGridName: linkedGrid?.name ?? null,
        linkedGridHref: linkedGrid ? `/grids/${linkedGrid.element}?grid_id=${linkedGrid.id}` : null,
        gridLinked: Boolean(team.gridId && linkedGrid),
        gridElementMatches: Boolean(linkedGrid && linkedGrid.element === team.element),
        mcClassFilled: Boolean(team.mcClass.trim()),
        mcSkillsFilled: mcSkills.length > 0,
        characterCount: teamCharacterCounts.get(team.id) ?? 0,
        warnings: teamWarnings
      };
    });

    if (elementGrids.length === 0) setupWarnings.push({ message: `${element} has no grids yet.`, fixHref: `/grids/${element}` });
    if (elementTeams.length === 0) setupWarnings.push({ message: `${element} has no teams yet.`, fixHref: `/teams?element=${element}` });
    if ((weaponCopyCountsByElement.get(element) ?? 0) === 0) setupWarnings.push({ message: `${element} has no weapon copy states recorded.`, fixHref: '/roster/weapons' });
    if ((summonCopyCountsByElement.get(element) ?? 0) === 0) setupWarnings.push({ message: `${element} has no summon copy states recorded.`, fixHref: '/roster/summons' });

    return {
      element,
      state: stateFromWarnings(warnings, setupWarnings, elementGrids.length > 0, elementTeams.length > 0),
      gridCount: elementGrids.length,
      teamCount: elementTeams.length,
      gridNames: elementGrids.map((grid) => grid.name),
      teamNames: elementTeams.map((team) => team.name),
      hasWeaponCopyStates: (weaponCopyCountsByElement.get(element) ?? 0) > 0,
      hasSummonCopyStates: (summonCopyCountsByElement.get(element) ?? 0) > 0,
      weaponCopyQuantity: weaponCopyCountsByElement.get(element) ?? 0,
      summonCopyQuantity: summonCopyCountsByElement.get(element) ?? 0,
      grids: gridSummaries,
      teams: teamSummaries,
      rawWarnings: warnings,
      rawSetupWarnings: setupWarnings
    };
  });

  const allTeamsLinked = teamRows.every((team) => Boolean(team.gridId && gridsById.has(team.gridId)));
  const allTeamGridElementsMatch = teamRows.every((team) => {
    const grid = team.gridId ? gridsById.get(team.gridId) : null;
    return Boolean(grid && grid.element === team.element);
  });
  const allTeamsHaveMc = teamRows.every((team) => team.mcClass.trim() && Array.isArray(team.mcSkills) && team.mcSkills.filter(Boolean).length > 0);

  let dailyTotal = 0, dailyCompleted = 0;
  let weeklyTotal = 0, weeklyCompleted = 0;
  let monthlyTotal = 0, monthlyCompleted = 0;
  let highPriorityRemaining = 0;

  for (const task of recurringTasks) {
    const complete = task.status.is_completed;
    
    if (task.frequency === 'daily') {
      dailyTotal++;
      if (complete) dailyCompleted++;
    } else if (task.frequency === 'weekly') {
      weeklyTotal++;
      if (complete) weeklyCompleted++;
    } else if (task.frequency === 'monthly') {
      monthlyTotal++;
      if (complete) monthlyCompleted++;
    }

    if (!complete && task.effective_priority === 'high') {
      highPriorityRemaining++;
    }
  }

  const routineSummary = {
    daily_completed: dailyCompleted,
    daily_total: dailyTotal,
    weekly_completed: weeklyCompleted,
    weekly_total: weeklyTotal,
    monthly_completed: monthlyCompleted,
    monthly_total: monthlyTotal,
    high_priority_remaining: highPriorityRemaining
  };

  const aiExportChecks = [
    { key: 'ownedCharacters', label: 'Has owned characters', ready: characterRows.some((character) => character.isOwned), fixHref: '/roster/characters' },
    { key: 'weaponCopyStates', label: 'Has weapon copy states', ready: weaponCopyRows.length > 0, fixHref: '/roster/weapons' },
    { key: 'summonCopyStates', label: 'Has summon copy states', ready: summonCopyRows.length > 0, fixHref: '/roster/summons' },
    { key: 'grids', label: 'Has at least one grid', ready: gridRows.length > 0, fixHref: '/grids' },
    { key: 'teams', label: 'Has at least one team', ready: teamRows.length > 0, fixHref: '/teams' },
    { key: 'teamGridLinks', label: 'Teams are linked to grids', ready: teamRows.length > 0 && allTeamsLinked, fixHref: '/teams' },
    { key: 'teamGridElements', label: 'Linked grids match team elements', ready: teamRows.length > 0 && allTeamGridElementsMatch, fixHref: '/teams' },
    { key: 'mcSetup', label: 'MC class and skills are filled', ready: teamRows.length > 0 && allTeamsHaveMc, fixHref: '/teams' }
  ];

  const nextFixes = elementReadinessRaw
    .flatMap((entry) => [
      ...entry.rawWarnings.map((w: any) => ({ element: entry.element, severity: 'Warning', message: w.message, fixHref: w.fixHref })),
      ...entry.rawSetupWarnings.map((w: any) => ({ element: entry.element, severity: entry.gridCount === 0 || entry.teamCount === 0 ? 'Incomplete' : 'Needs Setup', message: w.message, fixHref: w.fixHref }))
    ])
    .slice(0, 10);

  const elementReadiness = elementReadinessRaw.map(({ rawWarnings, rawSetupWarnings, ...rest }) => ({
    ...rest,
    warnings: rawWarnings.map((w: any) => w.message),
    setupWarnings: rawSetupWarnings.map((w: any) => w.message)
  }));

  return json({
    data: {
      generatedAt: new Date().toISOString(),
      aiExportReady: aiExportChecks.every((check) => check.ready),
      aiExportChecks,
      elements: elementReadiness,
      nextFixes,
      routineSummary
    }
  });
};
