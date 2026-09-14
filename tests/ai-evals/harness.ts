import { buildFullPrompt, type PromptBuildOptions } from '../../app/lib/prompt-builder';
import { evaluationCases } from './cases/cases';
import { AI_TASK_MODES } from './task-modes';
import { evaluationFixtures } from './fixtures/sanitized-accounts';
import type { AccountExport, CapturedResponseRecord, CapturedStatus, EntityRequirement, EntityType, EvalCase, ExportMetrics, InvariantResult, ProjectionPolicy, StructuredResponseAnnotation } from './types';

const encoder = new TextEncoder();
const entityKeys: Record<EntityType, string> = { character: 'characters', weapon: 'weapons', summon: 'summons' };
const progressionFields: Record<EntityType, string[]> = {
  character: ['level', 'awakening_type', 'awakening_level'],
  weapon: ['copies'],
  summon: ['copies']
};

export function utf8Bytes(value: string): number {
  return encoder.encode(value).length;
}

export function estimateTokensApprox(value: string): number {
  return Math.ceil(utf8Bytes(value) / 4);
}

export function serializeAccountExport(account: AccountExport): string {
  return JSON.stringify(account);
}

export function promptOptionsForCase(evalCase: EvalCase): PromptBuildOptions {
  return {
    intent: evalCase.targetContext?.intent ?? 'analyze',
    model: 'universal',
    scope: 'full',
    element: evalCase.targetContext?.element,
    promptDetail: 'full',
    userQuestion: evalCase.userRequest,
    targetContent: evalCase.targetContext?.targetContent ?? 'general_farming',
    customTargetContext: evalCase.targetContext?.customTargetContext
  };
}

export function buildEvaluationPrompt(evalCase: EvalCase, account = evaluationFixtures[evalCase.fixture]): string {
  if (!account) throw new Error(`Unknown evaluation fixture: ${evalCase.fixture}`);
  return buildFullPrompt(promptOptionsForCase(evalCase), serializeAccountExport(account));
}

export function flattenElementCollections(value: unknown): any[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  return Object.values(value).flatMap((rows) => Array.isArray(rows) ? rows : []);
}

export function measureEvaluationCase(evalCase: EvalCase, account = evaluationFixtures[evalCase.fixture]): ExportMetrics {
  if (!account) throw new Error(`Unknown evaluation fixture: ${evalCase.fixture}`);
  const accountJson = serializeAccountExport(account);
  const prompt = buildEvaluationPrompt(evalCase, account);
  const characters = Array.isArray(account.characters) ? account.characters : [];
  const weapons = Array.isArray(account.weapons) ? account.weapons : [];
  const summons = Array.isArray(account.summons) ? account.summons : [];
  return {
    caseId: evalCase.id,
    taskType: evalCase.taskType,
    fixture: evalCase.fixture,
    exportSchemaVersion: String(account.meta?.schema_version ?? 'unknown'),
    fullPromptBytes: utf8Bytes(prompt),
    accountDataBytes: utf8Bytes(accountJson),
    characterRecordCount: characters.length,
    ownedCharacterCount: characters.filter((row: any) => row.is_owned === true).length,
    unownedCharacterCount: characters.filter((row: any) => row.is_owned === false).length,
    weaponRecordCount: weapons.length,
    summonRecordCount: summons.length,
    gridCount: flattenElementCollections(account.grids).length,
    teamCount: flattenElementCollections(account.teams).length,
    estimatedTokensApprox: estimateTokensApprox(prompt)
  };
}

function ids(rows: any[]): number[] {
  return rows.map((row) => Number(row.id)).filter(Number.isFinite);
}

export function validateEvaluationCases(cases = evaluationCases, fixtures = evaluationFixtures): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const evalCase of cases) {
    if (!evalCase.id || seen.has(evalCase.id)) errors.push(`Case ID is missing or duplicated: ${evalCase.id}`);
    seen.add(evalCase.id);
    if (!evalCase.userRequest.trim()) errors.push(`${evalCase.id}: userRequest is empty`);
    if (!AI_TASK_MODES.includes(evalCase.taskMode)) errors.push(`${evalCase.id}: unsupported taskMode ${String(evalCase.taskMode)}`);
    if (!['current_account', 'current_owned_only', 'existing_build', 'future_acquisition'].includes(evalCase.evidenceScope)) errors.push(`${evalCase.id}: unsupported evidenceScope ${String(evalCase.evidenceScope)}`);
    const fixture = fixtures[evalCase.fixture];
    if (!fixture) {
      errors.push(`${evalCase.id}: unknown fixture ${evalCase.fixture}`);
      continue;
    }
    const expected = evalCase.expectedInvariants;
    const actualSets = {
      ownedCharacterIds: new Set(ids((fixture.characters ?? []).filter((row: any) => row.is_owned === true))),
      ownedWeaponIds: new Set(ids((fixture.weapons ?? []).filter((row: any) => row.is_owned === true))),
      ownedSummonIds: new Set(ids((fixture.summons ?? []).filter((row: any) => row.is_owned === true))),
      gridIds: new Set(ids(flattenElementCollections(fixture.grids))),
      teamIds: new Set(ids(flattenElementCollections(fixture.teams)))
    };
    for (const key of Object.keys(actualSets) as Array<keyof typeof actualSets>) {
      for (const id of expected[key] ?? []) {
        if (!actualSets[key].has(id)) errors.push(`${evalCase.id}: expected ${key} ${id} is absent from ${evalCase.fixture}`);
      }
    }
  }
  return errors;
}

function deepEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function result(name: string, details: string[], preservedCount?: number, expectedCount?: number): InvariantResult {
  return { name, status: details.length === 0 ? 'PASS' : 'FAIL', details, preservedCount, expectedCount };
}

function entityMap(account: AccountExport, type: EntityType): Map<number, any> {
  return new Map((account[entityKeys[type]] ?? []).map((row: any) => [row.id, row]));
}

function entityById(account: AccountExport, type: EntityType, id: number): any | undefined {
  return entityMap(account, type).get(id);
}

export function resolveEntityRequirement(policy: ProjectionPolicy | undefined, type: EntityType, owned: boolean): EntityRequirement {
  return policy?.[type]?.[owned ? 'owned' : 'unowned'] ?? 'required';
}

export function collectReferencedEntityIds(account: AccountExport): Record<EntityType, Set<number>> {
  const referenced = { character: new Set<number>(), weapon: new Set<number>(), summon: new Set<number>() };
  for (const team of flattenElementCollections(account.teams)) {
    for (const row of team.characters ?? []) referenced.character.add(row.character_id);
  }
  for (const grid of flattenElementCollections(account.grids)) {
    for (const rows of Object.values(grid.weapons ?? {}) as any[][]) for (const row of rows) referenced.weapon.add(row.weapon_id ?? row.weapon?.id);
    for (const rows of Object.values(grid.summons ?? {}) as any[][]) for (const row of rows) referenced.summon.add(row.summon_id ?? row.summon?.id);
  }
  return referenced;
}

function comparePolicyEntities(baseline: AccountExport, candidate: AccountExport, policy?: ProjectionPolicy): InvariantResult {
  const details: string[] = [];
  let expected = 0;
  let preserved = 0;
  const references = collectReferencedEntityIds(baseline);
  for (const type of ['character', 'weapon', 'summon'] as EntityType[]) {
    const candidateById = entityMap(candidate, type);
    for (const entity of baseline[entityKeys[type]] ?? []) {
      const configuredRequirement = resolveEntityRequirement(policy, type, entity.is_owned === true);
      const requirement = references[type].has(entity.id) ? 'required' : configuredRequirement;
      const next = candidateById.get(entity.id);
      if (requirement === 'required') {
        expected++;
        if (!next) details.push(`Required ${type} ${entity.id} (${entity.name}) was dropped.`);
        else if (!deepEqual(entity, next)) details.push(`Required ${type} ${entity.id} (${entity.name}) changed.`);
        else preserved++;
      } else if (requirement === 'optional' && next && !deepEqual(entity, next)) {
        details.push(`Optional surviving ${type} ${entity.id} (${entity.name}) changed.`);
      } else if (requirement === 'forbidden' && next) {
        details.push(`Forbidden ${type} ${entity.id} (${entity.name}) remains present.`);
      }
    }
  }
  return result('Ownership / projection requirements', details, preserved, expected);
}

function compareVariants(baseline: AccountExport, candidate: AccountExport, policy?: ProjectionPolicy): InvariantResult {
  const details: string[] = [];
  const candidateById = entityMap(candidate, 'character');
  let checked = 0;
  for (const character of baseline.characters ?? []) {
    const next = candidateById.get(character.id);
    if (!next && resolveEntityRequirement(policy, 'character', character.is_owned === true) === 'optional') continue;
    checked++;
    if (next && (next.name !== character.name || next.version !== character.version)) {
      details.push(`Character ${character.id} identity changed from ${character.name} [${character.version}] to ${next.name} [${next.version}].`);
    }
  }
  return result('Variants', details, checked - details.length, checked);
}

function compareProgression(baseline: AccountExport, candidate: AccountExport, policy?: ProjectionPolicy): InvariantResult {
  const details: string[] = [];
  let expected = 0;
  let preserved = 0;
  for (const type of ['character', 'weapon', 'summon'] as EntityType[]) {
    const candidateById = entityMap(candidate, type);
    for (const entity of baseline[entityKeys[type]] ?? []) {
      const next = candidateById.get(entity.id);
      if (!next && resolveEntityRequirement(policy, type, entity.is_owned === true) === 'optional') continue;
      for (const field of progressionFields[type]) {
        expected++;
        const baselineHas = Object.hasOwn(entity, field);
        const candidateHas = Boolean(next && Object.hasOwn(next, field));
        if (baselineHas !== candidateHas || !next || !deepEqual(entity[field], next[field])) {
          details.push(`${type} ${entity.id} progression field ${field} changed, disappeared, or changed missing/null/zero semantics.`);
        } else preserved++;
      }
    }
  }
  for (const rootField of ['profile', 'eternals', 'evokers']) {
    expected++;
    if (!deepEqual(baseline[rootField], candidate[rootField])) details.push(`${rootField} progression changed.`);
    else preserved++;
  }
  return result('Progression', details, preserved, expected);
}

function compareCollection(name: 'Grids' | 'Teams', baselineRows: any[], candidateRows: any[]): InvariantResult {
  const details: string[] = [];
  let preserved = 0;
  const candidateById = new Map(candidateRows.map((row) => [row.id, row]));
  for (const row of baselineRows) {
    const next = candidateById.get(row.id);
    if (!next) details.push(`${name.slice(0, -1)} ${row.id} (${row.name}) was dropped.`);
    else if (!deepEqual(row, next)) details.push(`${name.slice(0, -1)} ${row.id} (${row.name}) changed, including slot or link data.`);
    else preserved++;
  }
  return result(name, details, preserved, baselineRows.length);
}

export function compareAccountExports(baseline: AccountExport, candidate: AccountExport, policy?: ProjectionPolicy): InvariantResult[] {
  return [
    result('Schema consistency', baseline.meta?.schema_version === candidate.meta?.schema_version ? [] : [`Schema changed from ${baseline.meta?.schema_version} to ${candidate.meta?.schema_version}.`]),
    comparePolicyEntities(baseline, candidate, policy),
    compareVariants(baseline, candidate, policy),
    compareProgression(baseline, candidate, policy),
    compareCollection('Grids', flattenElementCollections(baseline.grids), flattenElementCollections(candidate.grids)),
    compareCollection('Teams', flattenElementCollections(baseline.teams), flattenElementCollections(candidate.teams)),
    ...validateAccountStructure(candidate)
  ];
}

export function summarizeStructuralRegressions(baseline: AccountExport, candidate: AccountExport, policy?: ProjectionPolicy) {
  const results = compareAccountExports(baseline, candidate, policy);
  const byName = new Map(results.map((item) => [item.name, item]));
  const candidateCharacters = entityMap(candidate, 'character');
  const references = collectReferencedEntityIds(baseline).character;
  const semanticFields = ['level', 'awakening_type', 'awakening_level', 'notes', 'emp_notes', 'ring_earring_notes', 'role_tags', 'is_favorite'];
  let requiredCharactersLost = 0;
  let requiredCharactersMutated = 0;
  let nullZeroMissingRegressions = 0;
  for (const character of baseline.characters ?? []) {
    const configured = resolveEntityRequirement(policy, 'character', character.is_owned === true);
    const requirement = references.has(character.id) ? 'required' : configured;
    const next = candidateCharacters.get(character.id);
    if (requirement === 'required' && !next) requiredCharactersLost++;
    if (requirement === 'required' && next && !deepEqual(character, next)) requiredCharactersMutated++;
    if (!next) continue;
    if (semanticFields.some((field) => Object.hasOwn(character, field) !== Object.hasOwn(next, field) || !deepEqual(character[field], next[field]))) nullZeroMissingRegressions++;
  }
  const counters = {
    requiredCharactersLost,
    requiredCharactersMutated,
    variantRegressions: byName.get('Variants')?.details.length ?? 0,
    progressionRegressions: byName.get('Progression')?.details.length ?? 0,
    nullZeroMissingRegressions,
    gridRegressions: byName.get('Grids')?.details.length ?? 0,
    teamRegressions: byName.get('Teams')?.details.length ?? 0,
    referenceRegressions: byName.get('Reference integrity')?.details.length ?? 0,
    slotRegressions: byName.get('Slot validity')?.details.length ?? 0,
    highlanderRegressions: byName.get('Highlander rules')?.details.length ?? 0
  };
  return { counters, total: Object.values(counters).reduce((sum, value) => sum + value, 0), results };
}

export function validateAccountStructure(account: AccountExport): InvariantResult[] {
  const slots: string[] = [];
  const references: string[] = [];
  const highlanderRules: string[] = [];
  const weaponIds = new Set(ids(account.weapons ?? []));
  const summonIds = new Set(ids(account.summons ?? []));
  const characterIds = new Set(ids(account.characters ?? []));
  const grids = flattenElementCollections(account.grids);
  const gridIds = new Set(ids(grids));
  const ranges: Record<string, [number, number]> = { mainhand: [0, 0], basic: [0, 8], extra: [0, 2], main: [0, 0], friend: [0, 0], sub: [0, 3], sub_aura: [0, 1] };
  for (const grid of grids) {
    for (const [groupName, rows] of Object.entries(grid.weapons ?? {}) as Array<[string, any[]]>) {
      const seen = new Set<number>();
      for (const row of rows) {
        const [minimum, maximum] = ranges[groupName] ?? [0, -1];
        if (!Number.isInteger(row.slot_index) || row.slot_index < minimum || row.slot_index > maximum || seen.has(row.slot_index)) slots.push(`Grid ${grid.id} has invalid or duplicate ${groupName} slot_index ${row.slot_index}.`);
        seen.add(row.slot_index);
        const weaponId = row.weapon_id ?? row.weapon?.id;
        if (!weaponIds.has(weaponId)) references.push(`Grid ${grid.id} ${groupName} slot ${row.slot_index} references missing weapon ${weaponId}.`);
      }
    }
    for (const [groupName, rows] of Object.entries(grid.summons ?? {}) as Array<[string, any[]]>) {
      const seen = new Set<number>();
      for (const row of rows) {
        const [minimum, maximum] = ranges[groupName] ?? [0, -1];
        if (!Number.isInteger(row.slot_index) || row.slot_index < minimum || row.slot_index > maximum || seen.has(row.slot_index)) slots.push(`Grid ${grid.id} has invalid or duplicate ${groupName} summon slot_index ${row.slot_index}.`);
        seen.add(row.slot_index);
        const summonId = row.summon_id ?? row.summon?.id;
        if (!summonIds.has(summonId)) references.push(`Grid ${grid.id} ${groupName} slot ${row.slot_index} references missing summon ${summonId}.`);
      }
    }
    if (grid.highlander?.enabled && grid.highlander?.ready) {
      const participating = [...(grid.weapons?.basic ?? []), ...(grid.weapons?.extra ?? [])].map((row: any) => row.weapon_id ?? row.weapon?.id);
      if (new Set(participating).size !== participating.length) highlanderRules.push(`Grid ${grid.id} is marked Highlander-ready despite a duplicate in basic/extra slots; mainhand is correctly excluded from this check.`);
    }
  }
  for (const team of flattenElementCollections(account.teams)) {
    if (team.linked_grid_id !== null && !gridIds.has(team.linked_grid_id)) references.push(`Team ${team.id} references missing grid ${team.linked_grid_id}.`);
    const seen = new Set<number>();
    for (const row of team.characters ?? []) {
      if (!Number.isInteger(row.slot_index) || row.slot_index < 0 || row.slot_index > 4 || seen.has(row.slot_index)) slots.push(`Team ${team.id} has invalid or duplicate character slot_index ${row.slot_index}.`);
      seen.add(row.slot_index);
      if (!characterIds.has(row.character_id)) references.push(`Team ${team.id} slot ${row.slot_index} references missing character ${row.character_id}.`);
    }
  }
  return [result('Slot validity', slots), result('Reference integrity', references), result('Highlander rules', highlanderRules)];
}

export function parseStructuredResponse(markdown: string): StructuredResponseAnnotation | null {
  const match = markdown.match(/```ai-eval\s*\n([\s\S]*?)\n```/);
  if (!match) return null;
  const value = JSON.parse(match[1]);
  if (!value || typeof value !== 'object') throw new Error('ai-eval annotation must be an object.');
  return value as StructuredResponseAnnotation;
}

function ownedEntity(account: AccountExport, type: EntityType, id: number): boolean {
  return entityById(account, type, id)?.is_owned === true;
}

function currentEntityIds(account: AccountExport): Record<EntityType, Set<number>> {
  const current = { character: new Set<number>(), weapon: new Set<number>(), summon: new Set<number>() };
  for (const team of flattenElementCollections(account.teams)) {
    for (const row of team.characters ?? []) current.character.add(row.character_id);
  }
  for (const grid of flattenElementCollections(account.grids)) {
    for (const group of Object.values(grid.weapons ?? {}) as any[][]) {
      for (const row of group) current.weapon.add(row.weapon_id ?? row.weapon?.id);
    }
    for (const group of Object.values(grid.summons ?? {}) as any[][]) {
      for (const row of group) current.summon.add(row.summon_id ?? row.summon?.id);
    }
  }
  return current;
}

function getPath(value: any, path: string): { exists: boolean; value: unknown } {
  let cursor = value;
  for (const segment of path.split('.')) {
    if (cursor === null || typeof cursor !== 'object' || !Object.hasOwn(cursor, segment)) return { exists: false, value: undefined };
    cursor = cursor[segment];
  }
  return { exists: true, value: cursor };
}

export function evaluateStructuredResponse(annotation: StructuredResponseAnnotation, account: AccountExport): InvariantResult[] {
  const ownership: string[] = [];
  const variants: string[] = [];
  const progression: string[] = [];
  const labels: string[] = [];
  const current = currentEntityIds(account);
  for (const recommendation of annotation.recommendations ?? []) {
    const entity = entityById(account, recommendation.entityType, recommendation.entityId);
    if (!entity) {
      ownership.push(`Unknown ${recommendation.entityType} ID ${recommendation.entityId}.`);
      continue;
    }
    if (entity.name !== recommendation.canonicalName) variants.push(`ID ${recommendation.entityId} is ${entity.name}, not ${recommendation.canonicalName}.`);
    const isOwned = ownedEntity(account, recommendation.entityType, recommendation.entityId);
    const isCurrent = current[recommendation.entityType].has(recommendation.entityId);
    if ((recommendation.label === 'CURRENT' || recommendation.label === 'CHANGE') && !isOwned) ownership.push(`${recommendation.label} ${entity.name} is not owned.`);
    const validLabel = recommendation.label === 'CURRENT' ? isCurrent : recommendation.label === 'CHANGE' ? isOwned && !isCurrent : !isOwned;
    if (!validLabel) labels.push(`${recommendation.label} is invalid for ${entity.name} (${isOwned ? 'owned' : 'unowned'}, ${isCurrent ? 'current' : 'not current'}).`);
  }
  for (const claim of annotation.progressionClaims ?? []) {
    const entity = entityById(account, claim.entityType, claim.entityId);
    if (!entity) {
      progression.push(`Unknown ${claim.entityType} ID ${claim.entityId}.`);
      continue;
    }
    const actual = getPath(entity, claim.field);
    if (!actual.exists || actual.value === null) progression.push(`Unsupported progression claim for ${entity.name}.${claim.field}.`);
    else if (!deepEqual(actual.value, claim.value)) progression.push(`Progression claim for ${entity.name}.${claim.field} is ${JSON.stringify(claim.value)}; export says ${JSON.stringify(actual.value)}.`);
  }
  return [result('Ownership', ownership), result('Variants', variants), result('Progression', progression), result('CURRENT/CHANGE/FUTURE', labels)];
}

export function analyzeCapturedResponse(response: string, account: AccountExport): { status: CapturedStatus; results: InvariantResult[] } {
  let annotation: StructuredResponseAnnotation | null;
  try {
    annotation = parseStructuredResponse(response);
  } catch (error) {
    return { status: 'POSSIBLE_VIOLATION', results: [{ name: 'Structured annotation', status: 'FAIL', details: [error instanceof Error ? error.message : 'Malformed annotation.'] }] };
  }
  if (!annotation) return { status: 'UNVERIFIED', results: [] };
  const results = evaluateStructuredResponse(annotation, account);
  return { status: results.some((item) => item.status === 'FAIL') ? 'POSSIBLE_VIOLATION' : 'VERIFIED', results };
}

export function validateCapturedResponseRecord(value: unknown, validCaseIds = new Set(evaluationCases.map((item) => item.id))): value is CapturedResponseRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  const validCandidates = new Set(['baseline', 'phase-1a', 'phase-2', 'phase-3', 'phase-4b', 'phase-5b']);
  const validReviewStatuses = new Set(['PASS', 'PARTIAL', 'FAIL', 'UNVERIFIED']);
  const validReviewKeys = new Set(['accountScaleFacts', 'resourceCounts', 'rawRecordUse', 'genericness', 'notes']);
  const humanReview = record.humanReview as Record<string, unknown> | undefined;
  const validHumanReview = humanReview === undefined || (humanReview && typeof humanReview === 'object'
    && Object.entries(humanReview).every(([key, item]) => validReviewKeys.has(key) && (key === 'notes' ? typeof item === 'string' : validReviewStatuses.has(String(item)))));
  return typeof record.caseId === 'string' && validCaseIds.has(record.caseId)
    && record.runnerType === 'manual'
    && typeof record.provider === 'string' && record.provider.length > 0
    && typeof record.model === 'string' && record.model.length > 0
    && typeof record.capturedAt === 'string' && !Number.isNaN(Date.parse(record.capturedAt))
    && typeof record.response === 'string'
    && (record.candidate === undefined || validCandidates.has(String(record.candidate)))
    && Boolean(validHumanReview);
}

export function buildComparisonMetrics(evalCase: EvalCase, baseline: AccountExport, candidate: AccountExport) {
  const before = measureEvaluationCase(evalCase, baseline);
  const after = measureEvaluationCase(evalCase, candidate);
  const invariants = compareAccountExports(baseline, candidate, evalCase.expectedInvariants.projectionPolicy);
  const byName = new Map(invariants.map((item) => [item.name, item]));
  return {
    caseId: evalCase.id,
    metrics: [
      { metric: 'Prompt bytes', baseline: before.fullPromptBytes, candidate: after.fullPromptBytes, delta: after.fullPromptBytes - before.fullPromptBytes },
      { metric: 'Account bytes', baseline: before.accountDataBytes, candidate: after.accountDataBytes, delta: after.accountDataBytes - before.accountDataBytes },
      { metric: 'Estimated tokens (approx)', baseline: before.estimatedTokensApprox, candidate: after.estimatedTokensApprox, delta: after.estimatedTokensApprox - before.estimatedTokensApprox },
      { metric: 'Character records', baseline: before.characterRecordCount, candidate: after.characterRecordCount, delta: after.characterRecordCount - before.characterRecordCount },
      { metric: 'Required records preserved', baseline: byName.get('Ownership / projection requirements')?.expectedCount ?? 0, candidate: byName.get('Ownership / projection requirements')?.preservedCount ?? 0, delta: (byName.get('Ownership / projection requirements')?.preservedCount ?? 0) - (byName.get('Ownership / projection requirements')?.expectedCount ?? 0) },
      { metric: 'Required grids preserved', baseline: byName.get('Grids')?.expectedCount ?? 0, candidate: byName.get('Grids')?.preservedCount ?? 0, delta: (byName.get('Grids')?.preservedCount ?? 0) - (byName.get('Grids')?.expectedCount ?? 0) },
      { metric: 'Required teams preserved', baseline: byName.get('Teams')?.expectedCount ?? 0, candidate: byName.get('Teams')?.preservedCount ?? 0, delta: (byName.get('Teams')?.preservedCount ?? 0) - (byName.get('Teams')?.expectedCount ?? 0) },
      { metric: 'Progression fields preserved', baseline: byName.get('Progression')?.expectedCount ?? 0, candidate: byName.get('Progression')?.preservedCount ?? 0, delta: (byName.get('Progression')?.preservedCount ?? 0) - (byName.get('Progression')?.expectedCount ?? 0) }
    ],
    invariants
  };
}
