export type GridCheckItem = {
  check: string;
  status: 'ok' | 'info' | 'warning' | 'critical';
  message: string;
};

export interface ChecklistGrid {
  name: string;
  element: string;
  category: string | null;
  highlanderEnabled: boolean;
}

export interface ChecklistWeaponSlot {
  slotType: string;
  weaponId: number;
  slotIndex?: number;
  stars: number;
  transcendenceLevel?: number;
}

export interface ChecklistSummonSlot {
  slotType: string;
  summonId: number;
  stars: number;
  transcendenceLevel?: number;
}

export interface ChecklistWeapon {
  name: string;
  element: string;
  series: string | null;
  isHighlanderEligible: boolean;
}

export interface ChecklistSummon {
  name: string;
  series: string | null;
}

export function isHighlanderRelevant(name: string, category: string | null) {
  return /caim|highlander/i.test(`${name} ${category ?? ''}`);
}

export function buildGridChecklist(
  grid: ChecklistGrid,
  weaponSlots: ChecklistWeaponSlot[],
  summonSlots: ChecklistSummonSlot[],
  weaponsById: Map<number, ChecklistWeapon>,
  summonsById: Map<number, ChecklistSummon>
): GridCheckItem[] {
  const checklist: GridCheckItem[] = [];

  // 1. Mainhand Selected
  const hasMainhand = weaponSlots.some((slot) => slot.slotType === 'mainhand');
  checklist.push({
    check: 'Mainhand weapon selected',
    status: hasMainhand ? 'ok' : 'critical',
    message: hasMainhand ? 'Mainhand weapon is assigned.' : 'Mainhand weapon slot is empty.'
  });

  // 2. Main Summon Selected
  const hasMainSummon = summonSlots.some((slot) => slot.slotType === 'main');
  checklist.push({
    check: 'Main summon selected',
    status: hasMainSummon ? 'ok' : 'critical',
    message: hasMainSummon ? 'Main summon is assigned.' : 'Main summon slot is empty.'
  });

  // 3. Friend Summon Selected
  const hasFriendSummon = summonSlots.some((slot) => slot.slotType === 'friend');
  checklist.push({
    check: 'Friend summon selected',
    status: hasFriendSummon ? 'ok' : 'critical',
    message: hasFriendSummon ? 'Friend summon is assigned.' : 'Friend summon slot is empty.'
  });

  // 4. Weapon Slot Count
  const isSandbox = /sandbox|replicard/i.test(`${grid.name} ${grid.category ?? ''}`) || weaponSlots.some((s) => s.slotType === 'extra');
  const expectedSlots = isSandbox ? 13 : 10;
  const actualSlots = weaponSlots.length;
  if (actualSlots === 0) {
    checklist.push({
      check: 'Weapon slots filled',
      status: 'critical',
      message: 'No weapons equipped in grid.'
    });
  } else if (actualSlots < expectedSlots) {
    checklist.push({
      check: 'Weapon slots filled',
      status: 'info',
      message: `Consider filling all weapon slots. Currently ${actualSlots}/${expectedSlots} slots occupied.`
    });
  } else {
    checklist.push({
      check: 'Weapon slots filled',
      status: 'ok',
      message: `Grid is fully populated with ${actualSlots} weapons.`
    });
  }

  const offElementSlots = weaponSlots
    .filter((slot) => slot.slotType === 'basic' || slot.slotType === 'extra')
    .map((slot) => ({ slot, weapon: weaponsById.get(slot.weaponId) }))
    .filter((entry) => entry.weapon && entry.weapon.element !== grid.element);
  checklist.push({
    check: 'off_element_weapons',
    status: offElementSlots.length > 0 ? 'warning' : 'ok',
    message: offElementSlots.length > 0
      ? `Slot(s) ${offElementSlots.map(({ slot }) => slot.slotIndex).join(', ')} contain off-element weapons (${offElementSlots.map(({ weapon }) => weapon?.name).join(', ')}). Off-element weapons do not receive grid aura boosts.`
      : 'All equipped weapons match the grid element.'
  });

  // 5. Multiple Dark Opus Weapons
  const opusSlots = weaponSlots.filter((slot) => weaponsById.get(slot.weaponId)?.series === 'Dark Opus');
  if (opusSlots.length > 1) {
    checklist.push({
      check: 'Dark Opus weapon limit',
      status: 'warning',
      message: `Multiple Dark Opus weapons equipped (${opusSlots.length}). A grid can only benefit from one.`
    });
  } else if (opusSlots.length === 1) {
    checklist.push({
      check: 'Dark Opus weapon limit',
      status: 'ok',
      message: 'One Dark Opus weapon equipped.'
    });
  } else {
    checklist.push({
      check: 'Dark Opus weapon limit',
      status: 'info',
      message: 'No Dark Opus weapon equipped. Consider adding one.'
    });
  }

  // 6. Dark Opus + Draconic Conflict in Basic/MH slots
  const basicOrMHSlots = weaponSlots.filter((slot) => slot.slotType === 'basic' || slot.slotType === 'mainhand');
  const hasBasicOpus = basicOrMHSlots.some((slot) => weaponsById.get(slot.weaponId)?.series === 'Dark Opus');
  const hasBasicDraconic = basicOrMHSlots.some((slot) => weaponsById.get(slot.weaponId)?.series === 'Draconic');
  if (hasBasicOpus && hasBasicDraconic) {
    checklist.push({
      check: 'Dark Opus & Draconic exclusivity',
      status: 'warning',
      message: 'Dark Opus and Draconic weapons are mutually exclusive in basic/mainhand slots.'
    });
  } else {
    checklist.push({
      check: 'Dark Opus & Draconic exclusivity',
      status: 'ok',
      message: 'No basic slot conflicts between Dark Opus and Draconic series.'
    });
  }

  // 7. Multiple Astral Weapons
  const astralCount = weaponSlots.filter((slot) => weaponsById.get(slot.weaponId)?.series === 'Astral').length;
  checklist.push({
    check: 'Astral weapon limit',
    status: astralCount > 1 ? 'warning' : 'ok',
    message: astralCount > 1
      ? `Multiple Astral weapons equipped (${astralCount}). You should only equip one.`
      : astralCount === 1 ? 'One Astral weapon equipped.' : 'No Astral weapons equipped.'
  });

  // 8. Multiple Ultima Weapons
  const ultimaCount = weaponSlots.filter((slot) => weaponsById.get(slot.weaponId)?.series === 'Ultima').length;
  checklist.push({
    check: 'Ultima weapon limit',
    status: ultimaCount > 1 ? 'warning' : 'ok',
    message: ultimaCount > 1
      ? `Multiple Ultima weapons equipped (${ultimaCount}). You should only equip one.`
      : ultimaCount === 1 ? 'One Ultima weapon equipped.' : 'No Ultima weapons equipped.'
  });

  // 9. Missing Seraphic (unless 5-star Opus present)
  const hasSeraphic = weaponSlots.some((slot) => weaponsById.get(slot.weaponId)?.series === 'Seraphic');
  const has5StarOpus = weaponSlots.some((slot) => {
    const w = weaponsById.get(slot.weaponId);
    return w?.series === 'Dark Opus' && slot.stars >= 5;
  });
  if (!hasSeraphic && !has5StarOpus) {
    checklist.push({
      check: 'Seraphic or 5★ Dark Opus',
      status: 'warning',
      message: 'Missing a Seraphic weapon or a 5-star Dark Opus key for damage cap boost.'
    });
  } else {
    checklist.push({
      check: 'Seraphic or 5★ Dark Opus',
      status: 'ok',
      message: hasSeraphic
        ? 'Seraphic weapon is present in the grid.'
        : '5★ Dark Opus is present to substitute the Seraphic cap key.'
    });
  }

  // 10. Magna vs Primal main summon / weapon alignment
  const boostableSlots = weaponSlots.filter((slot) => slot.slotType === 'basic' || slot.slotType === 'extra');
  const omegaWepCount = boostableSlots.filter((slot) => weaponsById.get(slot.weaponId)?.series === 'Omega').length;
  const primalWepCount = boostableSlots.filter((slot) => weaponsById.get(slot.weaponId)?.series === 'Primal').length;

  const mainSummon = summonSlots.find((slot) => slot.slotType === 'main');
  const mainSeries = mainSummon ? summonsById.get(mainSummon.summonId)?.series : null;

  if (mainSeries === 'Omega') {
    if (primalWepCount > omegaWepCount && primalWepCount >= 3) {
      checklist.push({
        check: 'Magna/Primal summon alignment',
        status: 'warning',
        message: `Aura mismatch: Main summon is Omega (Magna), but grid contains more Primal weapons (${primalWepCount}) than Omega weapons (${omegaWepCount}).`
      });
    } else {
      checklist.push({
        check: 'Magna/Primal summon alignment',
        status: 'ok',
        message: 'Main summon matches the Magna weapon boost layout.'
      });
    }
  } else if (mainSeries === 'Primal') {
    if (omegaWepCount > primalWepCount && omegaWepCount >= 3) {
      checklist.push({
        check: 'Magna/Primal summon alignment',
        status: 'warning',
        message: `Aura mismatch: Main summon is Primal, but grid contains more Omega (Magna) weapons (${omegaWepCount}) than Primal weapons (${primalWepCount}).`
      });
    } else {
      checklist.push({
        check: 'Magna/Primal summon alignment',
        status: 'ok',
        message: 'Main summon matches the Primal weapon boost layout.'
      });
    }
  } else {
    checklist.push({
      check: 'Magna/Primal summon alignment',
      status: 'info',
      message: mainSeries
        ? `Main summon is ${mainSeries} series; Magna/Primal auto-boost alignment check skipped.`
        : 'No main summon; Magna/Primal alignment check skipped.'
    });
  }

  // 11. Highlander check
  const highlanderRelevant = isHighlanderRelevant(grid.name, grid.category);
  const highlanderSlots = weaponSlots.filter((slot) => slot.slotType === 'basic' || slot.slotType === 'extra');
  const duplicateIds = new Set<number>();
  const seenIds = new Set<number>();
  let hasIneligibleHighlanderWeapon = false;

  for (const slot of highlanderSlots) {
    if (seenIds.has(slot.weaponId)) duplicateIds.add(slot.weaponId);
    seenIds.add(slot.weaponId);
    const w = weaponsById.get(slot.weaponId);
    if (w && !w.isHighlanderEligible) hasIneligibleHighlanderWeapon = true;
  }
  const duplicateNames = Array.from(duplicateIds).map((id) => weaponsById.get(id)?.name ?? `Weapon ${id}`);
  const highlanderValid = highlanderSlots.length > 0 && duplicateIds.size === 0 && !hasIneligibleHighlanderWeapon;

  if (highlanderRelevant || grid.highlanderEnabled) {
    if (!highlanderValid) {
      if (duplicateNames.length > 0) {
        checklist.push({
          check: 'Highlander grid validation',
          status: 'warning',
          message: `Grid has duplicate Highlander weapons: ${duplicateNames.join(', ')}.`
        });
      } else if (hasIneligibleHighlanderWeapon) {
        checklist.push({
          check: 'Highlander grid validation',
          status: 'warning',
          message: 'Grid includes weapons that are ineligible for Highlander boosts.'
        });
      } else {
        checklist.push({
          check: 'Highlander grid validation',
          status: 'warning',
          message: 'Highlander enabled, but no weapon slots are filled.'
        });
      }
    } else {
      checklist.push({
        check: 'Highlander grid validation',
        status: 'ok',
        message: 'Grid is valid for Highlander boosts (no duplicate weapons).'
      });
    }
  }

  // 12. Sandbox NWF/World weapons in extra slots
  if (isSandbox) {
    const hasNwfOrWorld = weaponSlots.some((slot) => {
      const w = weaponsById.get(slot.weaponId);
      return w?.series === 'NWF' || w?.series === 'World';
    });
    if (!hasNwfOrWorld) {
      checklist.push({
        check: 'Sandbox weapon utility',
        status: 'info',
        message: 'Consider adding New World Foundation (NWF) or World weapons for Sandbox extra-slot benefits.'
      });
    } else {
      checklist.push({
        check: 'Sandbox weapon utility',
        status: 'ok',
        message: 'Sandbox utility weapons (NWF/World) are equipped.'
      });
    }
  }

  return checklist;
}
