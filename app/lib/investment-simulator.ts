import { runGridDiagnostics } from './grid-diagnostics';
import type { ExportGridLike, ExportTeamLike, GridDiagnostics } from './grid-diagnostics';
import type { RaidProfile } from './raid-db';

export type VirtualUpgrade = {
  slotType: 'mainhand' | 'basic' | 'extra' | 'main' | 'friend' | 'sub' | 'sub_aura';
  slot_index: number;
  replaceWith?: {
    id: number;
    name: string;
    element: string;
    series: string;
  };
  targetStars?: number;
  targetTransLevel?: number;
  key_skill_2?: string | null;
  key_skill_3?: string | null;
  bindCopy?: boolean;
};

export type InvestmentImpact = {
  damascusBarsCost: number;
  goldBricksCost: number;
  sunlightStonesCost: number;
  beforeDiagnostics: GridDiagnostics;
  afterDiagnostics: GridDiagnostics;
  readinessShift: 'IMPROVED' | 'UNRESTRICTED' | 'NO_CHANGE' | 'DEGRADED';
};

const VIRTUAL_COPY_ID = 99999;

function cloneGrid(grid: ExportGridLike): ExportGridLike {
  return JSON.parse(JSON.stringify(grid));
}

/**
 * Damascus & Gold Brick Investment Simulator Core Engine.
 * Virtually applies uncaps, key swaps, and weapon replacements on a cloned sandbox grid,
 * then evaluates rare resource requirements and compares grid diagnostic shifts.
 */
export function simulateInvestment(
  team: ExportTeamLike,
  grid: ExportGridLike,
  upgrades: VirtualUpgrade[],
  targetRaid: RaidProfile,
): InvestmentImpact {
  const virtualGrid = cloneGrid(grid);
  let damascusBarsCost = 0;
  let goldBricksCost = 0;
  let sunlightStonesCost = 0;

  const beforeDiagnostics = runGridDiagnostics(team, grid, targetRaid);

  for (const up of upgrades) {
    const isWeapon = ['mainhand', 'basic', 'extra'].includes(up.slotType);
    const isSummon = ['main', 'friend', 'sub', 'sub_aura'].includes(up.slotType);

    if (isWeapon) {
      const typeKey = up.slotType as 'mainhand' | 'basic' | 'extra';
      const slotList = virtualGrid.weapons?.[typeKey] ?? [];
      let slot = slotList.find((s) => s.slot_index === up.slot_index);

      if (!slot) {
        if (up.replaceWith) {
          slot = {
            slot_index: up.slot_index,
            stars: 0,
            transcendence_level: 0,
            weapon_copy_id: null,
            weapon: {
              id: up.replaceWith.id,
              name: up.replaceWith.name,
              element: up.replaceWith.element,
              series: up.replaceWith.series,
            },
          };
          if (!virtualGrid.weapons) virtualGrid.weapons = {};
          if (!virtualGrid.weapons[typeKey]) virtualGrid.weapons[typeKey] = [];
          virtualGrid.weapons[typeKey].push(slot);
        } else {
          continue;
        }
      }

      const weapon = slot.weapon;

      if (up.replaceWith && weapon) {
        weapon.id = up.replaceWith.id;
        weapon.name = up.replaceWith.name;
        weapon.element = up.replaceWith.element;
        weapon.series = up.replaceWith.series;
        slot.stars = 0;
        slot.transcendence_level = 0;
      }

      const currentStars = slot.stars ?? 0;
      const currentTrans = slot.transcendence_level ?? 0;

      if (up.targetStars !== undefined && weapon) {
        const targetStars = up.targetStars;
        const deltaStars = Math.max(0, targetStars - currentStars);

        if (weapon.series === 'Primal' || weapon.series === 'Other') {
          // Premium Grand/Brickable weapons cost 1 Damascus Bar per star uncap
          damascusBarsCost += deltaStars;
        } else if (weapon.series === 'Dark Opus') {
          // Opus 4★ -> 5★ requires 1 Gold Brick
          if (currentStars < 5 && targetStars >= 5) {
            goldBricksCost += 1;
          }
        } else if (weapon.series === 'Ultima') {
          // Ultima 4★ -> 5★ requires 1 Gold Brick
          if (currentStars < 5 && targetStars >= 5) {
            goldBricksCost += 1;
          }
        }
        slot.stars = targetStars;
      }

      if (up.targetTransLevel !== undefined && weapon) {
        const targetTrans = up.targetTransLevel;
        if (weapon.series === 'Dark Opus') {
          // Opus Transcendence stage 1 (Level 210) requires 1 Gold Brick
          if (currentTrans === 0 && targetTrans >= 1) {
            goldBricksCost += 1;
          }
        }
        slot.transcendence_level = targetTrans;
      }

      if (up.key_skill_2 !== undefined) {
        slot.key_skill_2 = up.key_skill_2;
      }
      if (up.key_skill_3 !== undefined) {
        slot.key_skill_3 = up.key_skill_3;
      }

      if (up.bindCopy) {
        slot.weapon_copy_id = VIRTUAL_COPY_ID;
      }
    } else if (isSummon) {
      const typeKey = up.slotType as 'main' | 'friend' | 'sub' | 'sub_aura';
      const slotList = virtualGrid.summons?.[typeKey] ?? [];
      let slot = slotList.find((s) => s.slot_index === up.slot_index);

      if (!slot) {
        if (up.replaceWith) {
          slot = {
            slot_index: up.slot_index,
            stars: 0,
            transcendence_level: 0,
            summon_copy_id: null,
            summon: {
              id: up.replaceWith.id,
              name: up.replaceWith.name,
              element: up.replaceWith.element,
              series: up.replaceWith.series,
            },
          };
          if (!virtualGrid.summons) virtualGrid.summons = {};
          if (!virtualGrid.summons[typeKey]) virtualGrid.summons[typeKey] = [];
          virtualGrid.summons[typeKey].push(slot);
        } else {
          continue;
        }
      }

      const currentStars = slot.stars ?? 0;
      const summon = slot.summon;

      if (up.replaceWith && summon) {
        summon.id = up.replaceWith.id;
        summon.name = up.replaceWith.name;
        summon.element = up.replaceWith.element;
        summon.series = up.replaceWith.series;
      }

      if (up.targetStars !== undefined && summon) {
        const targetStars = up.targetStars;
        const deltaStars = Math.max(0, targetStars - currentStars);

        const premiumSummonSeries = [
          'Primal',
          'Providence',
          'Genesis',
          'Archangel',
          'Six Dragons',
          'Dynamis',
          'Other',
        ];
        if (premiumSummonSeries.includes(summon.series ?? '')) {
          // Premium summons cost 1 Sunlight Stone per star uncap
          sunlightStonesCost += deltaStars;
        }
        slot.stars = targetStars;
      }

      if (up.targetTransLevel !== undefined) {
        slot.transcendence_level = up.targetTransLevel;
      }

      if (up.bindCopy) {
        slot.summon_copy_id = VIRTUAL_COPY_ID;
      }
    }
  }

  const afterDiagnostics = runGridDiagnostics(team, virtualGrid, targetRaid);

  let readinessShift: 'IMPROVED' | 'UNRESTRICTED' | 'NO_CHANGE' | 'DEGRADED' = 'NO_CHANGE';

  const beforeBlockers = beforeDiagnostics.blockers.length;
  const beforeConditionals = beforeDiagnostics.conditionals.length;
  const afterBlockers = afterDiagnostics.blockers.length;
  const afterConditionals = afterDiagnostics.conditionals.length;

  if (afterDiagnostics.isValid && !beforeDiagnostics.isValid) {
    readinessShift = 'UNRESTRICTED';
  } else if (afterBlockers < beforeBlockers || afterConditionals < beforeConditionals) {
    readinessShift = 'IMPROVED';
  } else if (afterBlockers > beforeBlockers || afterConditionals > beforeConditionals) {
    readinessShift = 'DEGRADED';
  }

  return {
    damascusBarsCost,
    goldBricksCost,
    sunlightStonesCost,
    beforeDiagnostics,
    afterDiagnostics,
    readinessShift,
  };
}
