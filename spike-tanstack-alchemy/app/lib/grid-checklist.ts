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

  const hasMainhand = weaponSlots.some((slot) => slot.slotType === 'mainhand');
  checklist.push({
    check: 'Mainhand weapon selected',
    status: hasMainhand ? 'ok' : 'critical',
    message: hasMainhand ? 'Mainhand weapon is assigned.' : 'Mainhand weapon slot is empty.'
  });

  const mainSummon = summonSlots.find((slot) => slot.slotType === 'main');
  checklist.push({
    check: 'Main summon selected',
    status: mainSummon ? 'ok' : 'critical',
    message: mainSummon ? 'Main summon is assigned.' : 'Main summon slot is empty.'
  });

  const basicCount = weaponSlots.filter((slot) => slot.slotType === 'basic').length;
  checklist.push({
    check: 'Basic weapon slots filled',
    status: basicCount === 9 ? 'ok' : 'warning',
    message: `${basicCount}/9 basic weapon slots filled.`
  });

  const mainhandWeapon = weaponSlots.find((slot) => slot.slotType === 'mainhand');
  if (mainhandWeapon) {
    const w = weaponsById.get(mainhandWeapon.weaponId);
    if (w && w.element !== grid.element && w.element !== 'Any') {
      checklist.push({
        check: 'Mainhand element match',
        status: 'warning',
        message: `Mainhand element (${w.element}) differs from grid element (${grid.element}).`
      });
    }
  }

  if (grid.highlanderEnabled) {
    const poolRows = weaponSlots.filter((slot) => slot.slotType === 'basic' || slot.slotType === 'extra');
    const counts = new Map<number, number>();
    for (const slot of poolRows) {
      counts.set(slot.weaponId, (counts.get(slot.weaponId) || 0) + 1);
    }
    const dupes = Array.from(counts.entries()).filter(([, c]) => c > 1);
    checklist.push({
      check: 'Highlander duplicate check',
      status: dupes.length === 0 ? 'ok' : 'critical',
      message: dupes.length === 0 ? 'No duplicate weapons in grid pool.' : `${dupes.length} duplicate weapon(s) found in grid pool.`
    });
  }

  return checklist;
}
