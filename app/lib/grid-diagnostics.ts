import type { CombatElement, RaidProfile } from './raid-db';

export type DiagnosticType =
  | 'ELEMENT_MISMATCH'
  | 'UNBOUND_COPY'
  | 'MISSING_OPUS_KEY'
  | 'AURA_MISMATCH'
  | 'ATTACKER_ELEMENT_MISMATCH'
  | 'MISSING_PAYLOAD_CONTEXT';

export type DiagnosticSeverity = 'blocker' | 'conditional';

export type GridDiagnostic = {
  type: DiagnosticType;
  severity: DiagnosticSeverity;
  message: string;
  slot?: string;
};

export type GridDiagnostics = {
  isValid: boolean;
  blockers: GridDiagnostic[];
  conditionals: GridDiagnostic[];
  diagnostics: GridDiagnostic[];
};

type ExportWeapon = {
  id?: number;
  name?: string;
  element?: string;
  series?: string;
};

type ExportSummon = {
  id?: number;
  name?: string;
  element?: string;
  series?: string;
};

export type ExportGridWeaponSlot = {
  slot_index?: number;
  stars?: number;
  transcendence_level?: number;
  weapon_copy_id?: number | null;
  key_skill_2?: string | null;
  key_skill_3?: string | null;
  weapon?: ExportWeapon | null;
};

export type ExportGridSummonSlot = {
  slot_index?: number;
  stars?: number;
  transcendence_level?: number;
  summon_copy_id?: number | null;
  summon?: ExportSummon | null;
};

export type ExportGridLike = {
  element?: string;
  weapons?: Partial<Record<'mainhand' | 'basic' | 'extra', ExportGridWeaponSlot[]>>;
  summons?: Partial<Record<'main' | 'friend' | 'sub' | 'sub_aura', ExportGridSummonSlot[]>>;
};

export type ExportTeamLike = {
  element?: string;
};

function normalizeCopyId(slot: ExportGridWeaponSlot | ExportGridSummonSlot) {
  const copySlot = slot as ExportGridWeaponSlot & ExportGridSummonSlot;
  return copySlot.weapon_copy_id ?? copySlot.summon_copy_id ?? null;
}

function normalizeKeySkill2(slot: ExportGridWeaponSlot) {
  return slot.key_skill_2 ?? null;
}

function normalizeKeySkill3(slot: ExportGridWeaponSlot) {
  return slot.key_skill_3 ?? null;
}

function weaponSlots(grid: ExportGridLike) {
  return [
    ...(grid.weapons?.mainhand ?? []).map((slot) => ({ slotType: 'mainhand', slot })),
    ...(grid.weapons?.basic ?? []).map((slot) => ({ slotType: 'basic', slot })),
    ...(grid.weapons?.extra ?? []).map((slot) => ({ slotType: 'extra', slot })),
  ];
}

function summonSlots(grid: ExportGridLike) {
  return [
    ...(grid.summons?.main ?? []).map((slot) => ({ slotType: 'main', slot })),
    ...(grid.summons?.friend ?? []).map((slot) => ({ slotType: 'friend', slot })),
  ];
}

function slotLabel(slotType: string, slotIndex: number | undefined) {
  return `${slotType}:${slotIndex ?? 0}`;
}

function diagnostic(input: GridDiagnostic): GridDiagnostic {
  return input;
}

export function runGridDiagnostics(
  team: ExportTeamLike,
  grid: ExportGridLike,
  targetRaid: RaidProfile,
): GridDiagnostics {
  const diagnostics: GridDiagnostic[] = [];
  const teamElement = team.element as CombatElement | undefined;

  if (!teamElement || teamElement !== targetRaid.recommendedAttackerElement) {
    diagnostics.push(
      diagnostic({
        type: 'ATTACKER_ELEMENT_MISMATCH',
        severity: 'blocker',
        message: `Attacker element mismatch: ${teamElement ?? 'Unknown'} team into ${targetRaid.element} raid. ${targetRaid.name} is modeled for ${targetRaid.recommendedAttackerElement} attackers.`,
      }),
    );
  }

  for (const { slotType, slot } of weaponSlots(grid)) {
    const weapon = slot.weapon;
    if (!weapon) continue;
    const slotName = slotLabel(slotType, slot.slot_index);

    if (teamElement && weapon.element && weapon.element !== teamElement) {
      diagnostics.push(
        diagnostic({
          type: 'ELEMENT_MISMATCH',
          severity: 'blocker',
          slot: slotName,
          message: `Weapon element mismatch: ${weapon.name ?? `Weapon ${weapon.id ?? ''}`.trim()} (${weapon.element}) is equipped in a ${teamElement} grid.`,
        }),
      );
    }

    if (!normalizeCopyId(slot)) {
      diagnostics.push(
        diagnostic({
          type: 'UNBOUND_COPY',
          severity: 'conditional',
          slot: slotName,
          message: `Unbound copy: ${weapon.name ?? `Weapon ${weapon.id ?? ''}`.trim()} has no linked inventory copy, so exact uncap and transcendence state cannot be proven.`,
        }),
      );
    }

    if (weapon.series === 'Dark Opus' && (!normalizeKeySkill2(slot) || !normalizeKeySkill3(slot))) {
      diagnostics.push(
        diagnostic({
          type: 'MISSING_OPUS_KEY',
          severity: 'conditional',
          slot: slotName,
          message: `Incomplete Opus setup: ${weapon.name ?? `Weapon ${weapon.id ?? ''}`.trim()} is missing key_skill_2 or key_skill_3.`,
        }),
      );
    }
  }

  const mainSummon = summonSlots(grid).find((entry) => entry.slotType === 'main')?.slot.summon;
  const boostableWeaponSeries = weaponSlots(grid)
    .map(({ slot }) => slot.weapon?.series)
    .filter((series): series is string => series === 'Omega' || series === 'Primal');

  if (mainSummon?.series === 'Omega' && boostableWeaponSeries.includes('Primal')) {
    diagnostics.push(
      diagnostic({
        type: 'AURA_MISMATCH',
        severity: 'blocker',
        message: `Aura mismatch: ${mainSummon.name ?? 'Main summon'} is Omega, but the grid includes Primal-series weapons.`,
      }),
    );
  }

  if (mainSummon?.series === 'Primal' && boostableWeaponSeries.includes('Omega')) {
    diagnostics.push(
      diagnostic({
        type: 'AURA_MISMATCH',
        severity: 'blocker',
        message: `Aura mismatch: ${mainSummon.name ?? 'Main summon'} is Primal, but the grid includes Omega-series weapons.`,
      }),
    );
  }

  const blockers = diagnostics.filter((entry) => entry.severity === 'blocker');
  const conditionals = diagnostics.filter((entry) => entry.severity === 'conditional');

  return {
    isValid: blockers.length === 0,
    blockers,
    conditionals,
    diagnostics,
  };
}
