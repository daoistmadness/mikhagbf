import {
  runGridDiagnostics,
  type ExportGridLike,
  type ExportTeamLike,
  type GridDiagnostic,
  type GridDiagnostics,
} from './grid-diagnostics';
import { sieteRaidProfile, type RaidProfile } from './raid-db';

export type OmenStatus = 'GAP' | 'CONDITIONAL' | 'PASS';
export type ReadinessStatus = 'NOT READY' | 'CONDITIONAL' | 'READY';

export type TacticalSignal = {
  kind: 'swap-setup' | 'fated-chain' | 'burst-option' | 'defensive-tag';
  source: 'slot_role' | 'role_tags' | 'mc_skills' | 'wiki_details';
  characterName?: string;
  slot_index?: number;
  evidence: string;
};

export type OmenAssessment = {
  raidId: string;
  raidName: string;
  teamResolved: boolean;
  gridResolved: boolean;
  teamElement?: string;
  gridElement?: string;
  tacticalSignals: TacticalSignal[];
  damageReadiness: {
    status: 'PASS' | 'CONDITIONAL' | 'UNPROVEN';
    evidence: string;
  };
  survivalReadiness: {
    status: 'PASS' | 'CONDITIONAL' | 'UNPROVEN';
    evidence: string;
  };
};

export type OmenResult = {
  omenId: string;
  omenName: string;
  status: OmenStatus;
  evidence: string;
};

export type SimulationResult = {
  raid: RaidProfile;
  readiness: ReadinessStatus;
  diagnostics: GridDiagnostics;
  results: OmenResult[];
  assessment: OmenAssessment;
};

type NamedTeamRecord = {
  key?: string;
  value: ExportTeamLike;
};

type NamedGridRecord = {
  key?: string;
  value: ExportGridLike;
};

type AnyRecord = Record<string, unknown>;

type TeamCharacterRecord = {
  slot_index?: number;
  position?: string;
  character_id?: number;
  character_name?: string;
  element?: string;
  is_essential?: boolean;
  slot_role?: string;
};

type CharacterRecord = {
  id?: number;
  name?: string;
  element?: string;
  role_tags?: string;
  wiki_details?: AnyRecord;
};

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function normalizeString(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeLower(value: unknown) {
  return normalizeString(value).toLowerCase();
}

function splitTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap((entry) => splitTags(entry));
  if (typeof value !== 'string') return [];
  return value
    .split(/[\n,;|/]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function collectNamedTeamRecords(value: unknown): NamedTeamRecord[] {
  if (Array.isArray(value)) {
    return value.filter(isRecord).map((entry) => ({ value: entry as ExportTeamLike }));
  }

  if (!isRecord(value)) return [];

  return Object.entries(value).map(([key, entry]) => ({ key, value: entry as ExportTeamLike }));
}

function collectNamedGridRecords(value: unknown): NamedGridRecord[] {
  if (Array.isArray(value)) {
    return value.filter(isRecord).map((entry) => ({ value: entry as ExportGridLike }));
  }

  if (!isRecord(value)) return [];

  return Object.entries(value).map(([key, entry]) => ({ key, value: entry as ExportGridLike }));
}

function collectCharacters(value: unknown): CharacterRecord[] {
  return toArray<unknown>(value)
    .filter(isRecord)
    .map((entry) => entry as CharacterRecord);
}

function collectTeamCharacters(value: unknown): TeamCharacterRecord[] {
  return toArray<unknown>(value)
    .filter(isRecord)
    .map((entry) => entry as TeamCharacterRecord);
}

function collectTeamMcSkills(team: ExportTeamLike | null) {
  const teamRecord = team as AnyRecord | null;
  if (!teamRecord || !isRecord(teamRecord.mc)) return [] as string[];

  return toArray<unknown>(teamRecord.mc.skills).filter(
    (skill): skill is string => typeof skill === 'string',
  );
}

function resolveTeam(userPayload: unknown, targetRaid: RaidProfile): ExportTeamLike | null {
  if (!isRecord(userPayload)) return null;

  if (isRecord(userPayload.team)) return userPayload.team as ExportTeamLike;

  const namedTeams = collectNamedTeamRecords(userPayload.teams);
  const targetElement = targetRaid.recommendedAttackerElement;
  const selectedTeam =
    namedTeams.find(
      ({ key, value }) => normalizeString(value.element) === targetElement || key === targetElement,
    )?.value ??
    namedTeams.find(({ value }) => normalizeString(value.element) === targetElement)?.value ??
    namedTeams[0]?.value ??
    null;

  return selectedTeam;
}

function resolveGrid(
  userPayload: unknown,
  team: ExportTeamLike | null,
  targetRaid: RaidProfile,
): ExportGridLike | null {
  if (!isRecord(userPayload)) return null;

  if (isRecord(userPayload.grid)) return userPayload.grid as ExportGridLike;

  if (team && isRecord((team as AnyRecord).linked_grid)) {
    return (team as AnyRecord).linked_grid as ExportGridLike;
  }

  const namedGrids = collectNamedGridRecords(userPayload.grids);
  const teamElement = normalizeString(team?.element);
  const selectedGrid =
    namedGrids.find(
      ({ key, value }) => normalizeString(value.element) === teamElement || key === teamElement,
    )?.value ??
    namedGrids.find(({ value }) => normalizeString(value.element) === teamElement)?.value ??
    namedGrids.find(
      ({ value }) => normalizeString(value.element) === targetRaid.recommendedAttackerElement,
    )?.value ??
    namedGrids[0]?.value ??
    null;

  return selectedGrid;
}

function buildMissingContextDiagnostics(message: string): GridDiagnostics {
  const diagnostic: GridDiagnostic = {
    type: 'MISSING_PAYLOAD_CONTEXT',
    severity: 'conditional',
    message,
  };

  return {
    isValid: true,
    blockers: [],
    conditionals: [diagnostic],
    diagnostics: [diagnostic],
  };
}

function collectWikiText(details: unknown) {
  if (!isRecord(details)) return '';

  const parts: string[] = [];
  const chargeAttack = details.charge_attack;
  if (isRecord(chargeAttack)) {
    parts.push(normalizeString(chargeAttack.name), normalizeString(chargeAttack.description));
  }

  for (const key of ['skills', 'support_skills', 'supportSkills'] as const) {
    for (const entry of toArray<unknown>(details[key])) {
      if (!isRecord(entry)) continue;
      parts.push(normalizeString(entry.name), normalizeString(entry.description));
    }
  }

  return parts.filter(Boolean).join(' \n').toLowerCase();
}

function buildTacticalSignals(team: ExportTeamLike | null, characters: CharacterRecord[]) {
  const teamCharacters = collectTeamCharacters((team as AnyRecord | null)?.characters);
  const characterById = new Map<number, CharacterRecord>();
  const characterByName = new Map<string, CharacterRecord>();

  for (const character of characters) {
    if (typeof character.id === 'number') characterById.set(character.id, character);
    if (typeof character.name === 'string') characterByName.set(character.name, character);
  }

  const tacticalSignals: TacticalSignal[] = [];

  for (const slot of teamCharacters) {
    const linkedCharacter =
      (typeof slot.character_id === 'number' && characterById.get(slot.character_id)) ||
      (typeof slot.character_name === 'string'
        ? characterByName.get(slot.character_name)
        : undefined) ||
      null;
    const slotRole = normalizeLower(slot.slot_role);
    const roleTags = splitTags(linkedCharacter?.role_tags).map((tag: string) => tag.toLowerCase());
    const wikiText = collectWikiText(linkedCharacter?.wiki_details);
    const characterName =
      slot.character_name ?? linkedCharacter?.name ?? `Slot ${slot.slot_index ?? 0}`;
    const slot_index = slot.slot_index;

    if (slotRole === 'sacrifice') {
      tacticalSignals.push({
        kind: 'swap-setup',
        source: 'slot_role',
        characterName,
        slot_index,
        evidence: `Team slot ${slot_index ?? 0} is tagged as Sacrifice.`,
      });
    }

    if (slotRole === 'swap target') {
      tacticalSignals.push({
        kind: 'swap-setup',
        source: 'slot_role',
        characterName,
        slot_index,
        evidence: `Team slot ${slot_index ?? 0} is tagged as Swap Target.`,
      });
    }

    if (roleTags.some((tag: string) => tag.includes('sacrifice') || tag.includes('swap target'))) {
      tacticalSignals.push({
        kind: 'swap-setup',
        source: 'role_tags',
        characterName,
        slot_index,
        evidence: `${characterName} has user-authored role_tags indicating a swap/sacrifice setup.`,
      });
    }

    if (
      roleTags.some((tag: string) => tag.includes('fated chain') || tag.includes('chain burst'))
    ) {
      tacticalSignals.push({
        kind: 'fated-chain',
        source: 'role_tags',
        characterName,
        slot_index,
        evidence: `${characterName} has role_tags that explicitly mention Fated Chain or chain burst support.`,
      });
    }

    if (roleTags.some((tag: string) => tag.includes('burst'))) {
      tacticalSignals.push({
        kind: 'burst-option',
        source: 'role_tags',
        characterName,
        slot_index,
        evidence: `${characterName} has role_tags that explicitly mention burst support.`,
      });
    }

    if (
      roleTags.some(
        (tag: string) =>
          tag.includes('guts') ||
          tag.includes('plain damage cut') ||
          tag.includes('plain damage immunity'),
      )
    ) {
      tacticalSignals.push({
        kind: 'defensive-tag',
        source: 'role_tags',
        characterName,
        slot_index,
        evidence: `${characterName} has role_tags mentioning guts or plain-damage mitigation.`,
      });
    }

    if (wikiText.includes('fated chain') || wikiText.includes('chain burst')) {
      tacticalSignals.push({
        kind: 'fated-chain',
        source: 'wiki_details',
        characterName,
        slot_index,
        evidence: `${characterName} wiki details explicitly mention Fated Chain or chain burst support.`,
      });
    }

    if (wikiText.includes('burst')) {
      tacticalSignals.push({
        kind: 'burst-option',
        source: 'wiki_details',
        characterName,
        slot_index,
        evidence: `${characterName} wiki details explicitly mention burst support.`,
      });
    }

    if (
      wikiText.includes('guts') ||
      wikiText.includes('plain damage cut') ||
      wikiText.includes('plain damage immunity')
    ) {
      tacticalSignals.push({
        kind: 'defensive-tag',
        source: 'wiki_details',
        characterName,
        slot_index,
        evidence: `${characterName} wiki details explicitly mention guts or plain-damage mitigation.`,
      });
    }

    for (const mcSkill of collectTeamMcSkills(team)) {
      const skillName = normalizeString(mcSkill);
      const lowerSkill = skillName.toLowerCase();
      if (!skillName) continue;

      if (
        lowerSkill.includes('burst') ||
        lowerSkill.includes('chain') ||
        lowerSkill.includes('charge')
      ) {
        tacticalSignals.push({
          kind: lowerSkill.includes('burst') ? 'burst-option' : 'fated-chain',
          source: 'mc_skills',
          characterName: 'MC',
          evidence: `MC skill "${skillName}" is an explicit burst/charge support signal.`,
        });
      }
    }
  }

  const swapSetupPresent =
    teamCharacters.some((slot) => normalizeLower(slot.slot_role) === 'sacrifice') &&
    teamCharacters.some(
      (slot) =>
        (slot.position === 'backline' || slot.position === 'sub') &&
        normalizeLower(slot.slot_role) === 'swap target',
    );

  if (swapSetupPresent) {
    tacticalSignals.push({
      kind: 'swap-setup',
      source: 'slot_role',
      evidence:
        'The team layout places a Sacrifice frontline character ahead of a Swap Target backline/sub character.',
    });
  }

  return tacticalSignals;
}

function buildOmenEvidence(
  omen: RaidProfile['omens'][number],
  assessment: OmenAssessment,
  diagnostics: GridDiagnostics,
) {
  if (diagnostics.blockers.length > 0) {
    return `Blocked by deterministic diagnostics: ${diagnostics.blockers[0].message}`;
  }

  if (!assessment.teamResolved || !assessment.gridResolved) {
    return `Roster payload is incomplete, so ${omen.value.toLocaleString()} ${omen.thresholdType === 'plain-damage-survival' ? 'plain damage survival' : 'damage burst'} remains unprovable.`;
  }

  if (omen.thresholdType === 'plain-damage-survival') {
    return assessment.survivalReadiness.evidence;
  }

  return assessment.damageReadiness.evidence;
}

function evaluateDamageReadiness(assessment: OmenAssessment) {
  const burstSignals = assessment.tacticalSignals.filter(
    (signal) => signal.kind === 'burst-option' || signal.kind === 'fated-chain',
  );

  if (!assessment.teamResolved || !assessment.gridResolved) {
    return {
      status: 'UNPROVEN' as const,
      evidence:
        'The roster payload is sparse, so 77,777,777 damage cannot be proven from missing team or grid context.',
    };
  }

  if (burstSignals.length > 0) {
    return {
      status: 'CONDITIONAL' as const,
      evidence: `Explicit burst or Fated Chain signals were found (${burstSignals.map((signal) => signal.evidence).join(' ')}), but the export still does not provide weapon coefficients, base attack values, or damage caps, so 77,777,777 damage remains unproven.`,
    };
  }

  return {
    status: 'CONDITIONAL' as const,
    evidence:
      'No explicit burst or Fated Chain signal was found, and the export does not provide weapon coefficients, base attack values, or damage caps, so 77,777,777 damage remains unprovable.',
  };
}

function evaluateSurvivalReadiness(assessment: OmenAssessment) {
  const defenseSignals = assessment.tacticalSignals.filter(
    (signal) => signal.kind === 'defensive-tag',
  );
  const immunitySignal = defenseSignals.find((signal) =>
    /plain damage immunity|100% plain damage cut|plain damage nullification/i.test(signal.evidence),
  );
  const allAlliesSignal = defenseSignals.some((signal) => /all allies/i.test(signal.evidence));

  if (!assessment.teamResolved || !assessment.gridResolved) {
    return {
      status: 'UNPROVEN' as const,
      evidence:
        'The roster payload is sparse, so survival against 77,777 plain damage cannot be proven from missing team, grid, or HP context.',
    };
  }

  if (immunitySignal && allAlliesSignal) {
    return {
      status: 'PASS' as const,
      evidence: `Explicit all-allies plain-damage immunity was found (${immunitySignal.evidence}), which is sufficient to prove survival against 77,777 plain damage.`,
    };
  }

  if (defenseSignals.length > 0) {
    return {
      status: 'CONDITIONAL' as const,
      evidence: `Explicit defensive tags were found (${defenseSignals.map((signal) => signal.evidence).join(' ')}), but the export does not include party HP totals or full mitigation math, so survival against 77,777 plain damage remains conditional.`,
    };
  }

  return {
    status: 'CONDITIONAL' as const,
    evidence:
      'No explicit guts or plain-damage mitigation tag was found, and the export does not include party HP totals or mitigation math, so survival against 77,777 plain damage remains unprovable.',
  };
}

export function simulateOmenReadiness(
  userPayload: unknown,
  targetRaid: RaidProfile = sieteRaidProfile,
): SimulationResult {
  const team = resolveTeam(userPayload, targetRaid);
  const grid = resolveGrid(userPayload, team, targetRaid);
  const characters = isRecord(userPayload) ? collectCharacters(userPayload.characters) : [];
  const teamResolved = Boolean(team);
  const gridResolved = Boolean(grid);
  const diagnostics =
    teamResolved && gridResolved
      ? runGridDiagnostics(team as ExportTeamLike, grid as ExportGridLike, targetRaid)
      : buildMissingContextDiagnostics(
          teamResolved
            ? 'No grid payload could be resolved, so the omen simulator can only return conditional readiness.'
            : 'No team payload could be resolved, so the omen simulator can only return conditional readiness.',
        );

  const assessment: OmenAssessment = {
    raidId: targetRaid.id,
    raidName: targetRaid.name,
    teamResolved,
    gridResolved,
    teamElement: normalizeString(team?.element) || undefined,
    gridElement: normalizeString(grid?.element) || undefined,
    tacticalSignals: buildTacticalSignals(team, characters),
    damageReadiness: {
      status: 'UNPROVEN',
      evidence: 'Damage readiness has not been evaluated yet.',
    },
    survivalReadiness: {
      status: 'UNPROVEN',
      evidence: 'Survival readiness has not been evaluated yet.',
    },
  };

  assessment.damageReadiness = evaluateDamageReadiness(assessment);
  assessment.survivalReadiness = evaluateSurvivalReadiness(assessment);

  const results: OmenResult[] = targetRaid.omens.map((omen): OmenResult => {
    if (diagnostics.blockers.length > 0) {
      return {
        omenId: omen.id,
        omenName: omen.name,
        status: 'GAP',
        evidence: `Blocked by deterministic diagnostics: ${diagnostics.blockers[0].message}`,
      };
    }

    if (omen.thresholdType === 'plain-damage-survival') {
      return {
        omenId: omen.id,
        omenName: omen.name,
        status: assessment.survivalReadiness.status === 'PASS' ? 'PASS' : 'CONDITIONAL',
        evidence: buildOmenEvidence(omen, assessment, diagnostics),
      };
    }

    return {
      omenId: omen.id,
      omenName: omen.name,
      status: assessment.damageReadiness.status === 'PASS' ? 'PASS' : 'CONDITIONAL',
      evidence: buildOmenEvidence(omen, assessment, diagnostics),
    };
  });

  const readiness: ReadinessStatus =
    diagnostics.blockers.length > 0
      ? 'NOT READY'
      : results.every((result) => result.status === 'PASS')
        ? 'READY'
        : 'CONDITIONAL';

  return {
    raid: targetRaid,
    readiness,
    diagnostics,
    results,
    assessment,
  };
}

export function simulateSieteHL(
  team: ExportTeamLike,
  grid: ExportGridLike,
  targetRaid: RaidProfile = sieteRaidProfile,
): SimulationResult {
  return simulateOmenReadiness({ team, grid }, targetRaid);
}
