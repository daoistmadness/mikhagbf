import { isDeepStrictEqual } from 'node:util';
import { validateDerivedSummary } from '../derived-summary';
import { detectAuthorityConflicts, FIELD_SEMANTICS_VERSION } from '../field-semantics/contract';
import { serializeAccountExport, summarizeStructuralRegressions, utf8Bytes } from '../harness';
import { getAiTaskDefinition } from '../task-modes';
import { buildEvidenceDependencyGraph } from '../task-evidence/dependencies';
import { resolveCaseEvidenceContract, TASK_EVIDENCE_VERSION } from '../task-evidence/contract';
import type { AccountExport, EvalCase } from '../types';
import { buildPhase4bCandidate, buildPhase4bCandidatePrompt, rehydrateSparseAccordingToSemantics } from './phase-4b';
import { RAW_ACCOUNT_MARKER, serializeDerivedSummary } from './phase-3';

export const PHASE_5B_CANDIDATE_METADATA = {
  candidate: 'phase-5b',
  selectedTaskMode: 'progression_review',
  selectedEvidenceScope: 'current_account',
  selectedDataset: 'characters.unowned',
  characterProjection: 'phase-1a',
  responseContract: 'progression-review-v1',
  derivedSummary: 'summary-v1',
  fieldSemantics: FIELD_SEMANTICS_VERSION,
  taskEvidence: TASK_EVIDENCE_VERSION,
  projectionOrder: ['phase-4b-sparse-raw', 'phase-5b-record-projection'],
  elementFiltering: false,
  otherDatasetProjection: false,
  productionDefault: false
} as const;

export const TASK_EVIDENCE_PROJECTION_HEADING = '## Task Evidence Projection';
export const TASK_EVIDENCE_PROJECTION_TEXT = `${TASK_EVIDENCE_PROJECTION_HEADING}

This ${TASK_EVIDENCE_VERSION} current-account progression export includes all account-owned and reference-required character records. Optional unowned acquisition candidates may be omitted because this request concerns improving the current account. Their omission does not mean no other characters exist globally. Do not rank specific future acquisitions from missing registry data; acquisition analysis requires future_acquisition scope.`;

export interface CharacterProjectionRemoval {
  characterId: number;
  canonicalName: string;
  reason: 'characters.unowned=optional_candidate';
  contractVersion: typeof TASK_EVIDENCE_VERSION;
}

export interface CharacterReferencePromotion {
  characterId: number;
  canonicalName: string;
  reasons: string[];
  contractVersion: typeof TASK_EVIDENCE_VERSION;
}

export interface TaskEvidenceProjectionResult {
  value: AccountExport;
  applied: boolean;
  optionalUnownedDiscovered: number;
  optionalUnownedRemoved: number;
  optionalUnownedPromoted: number;
  removals: CharacterProjectionRemoval[];
  promotions: CharacterReferencePromotion[];
}

export interface Phase5bCandidate extends TaskEvidenceProjectionResult {
  phase4bSparseRawAccount: AccountExport;
  projectedRawAccount: AccountExport;
  derivedSummary: ReturnType<typeof buildPhase4bCandidate>['derivedSummary'];
}

export function isPhase5bSelectedScope(evalCase: EvalCase): boolean {
  return evalCase.taskMode === PHASE_5B_CANDIDATE_METADATA.selectedTaskMode
    && evalCase.evidenceScope === PHASE_5B_CANDIDATE_METADATA.selectedEvidenceScope;
}

function referencePromotionReasons(account: AccountExport): Map<number, string[]> {
  const graph = buildEvidenceDependencyGraph(account);
  const reasons = new Map<number, string[]>();
  for (const reference of graph.references.filter((row) => row.target.startsWith('character:'))) {
    const characterId = Number(reference.target.slice('character:'.length));
    if (!Number.isFinite(characterId)) continue;
    const rows = reasons.get(characterId) ?? [];
    rows.push(`${reference.type}:${reference.source}->${reference.target}`);
    reasons.set(characterId, rows);
  }
  for (const conflict of detectAuthorityConflicts(account)) {
    const rows = reasons.get(conflict.characterId) ?? [];
    rows.push(`authority_conflict:${conflict.domain}:${conflict.name}`);
    reasons.set(conflict.characterId, rows);
  }
  return new Map([...reasons].map(([id, rows]) => [id, [...new Set(rows)].sort()]));
}

export function applyTaskEvidenceV1CurrentProgressionProjection(raw: AccountExport, evalCase: EvalCase): TaskEvidenceProjectionResult {
  if (!isPhase5bSelectedScope(evalCase)) {
    return { value: raw, applied: false, optionalUnownedDiscovered: 0, optionalUnownedRemoved: 0, optionalUnownedPromoted: 0, removals: [], promotions: [] };
  }
  const contract = resolveCaseEvidenceContract(evalCase);
  const decision = contract.datasets['characters.unowned'];
  if (contract.version !== TASK_EVIDENCE_VERSION || decision.requirement !== 'optional_candidate') {
    throw new Error(`Phase 5B requires ${TASK_EVIDENCE_VERSION} characters.unowned=optional_candidate for ${evalCase.taskMode}/${evalCase.evidenceScope}.`);
  }

  const promotionReasons = referencePromotionReasons(raw);
  const removals: CharacterProjectionRemoval[] = [];
  const promotions: CharacterReferencePromotion[] = [];
  const characters = (raw.characters ?? []).filter((character: any) => {
    if (character.is_owned === true) return true;
    const reasons = promotionReasons.get(Number(character.id)) ?? [];
    if (reasons.length > 0) {
      promotions.push({ characterId: Number(character.id), canonicalName: String(character.name), reasons, contractVersion: TASK_EVIDENCE_VERSION });
      return true;
    }
    removals.push({ characterId: Number(character.id), canonicalName: String(character.name), reason: 'characters.unowned=optional_candidate', contractVersion: TASK_EVIDENCE_VERSION });
    return false;
  });
  return {
    value: { ...raw, characters },
    applied: true,
    optionalUnownedDiscovered: removals.length + promotions.length,
    optionalUnownedRemoved: removals.length,
    optionalUnownedPromoted: promotions.length,
    removals,
    promotions
  };
}

export function buildPhase5bCandidate(evalCase: EvalCase, baseline: AccountExport): Phase5bCandidate {
  const phase4b = buildPhase4bCandidate(evalCase, baseline);
  const projection = applyTaskEvidenceV1CurrentProgressionProjection(phase4b.sparseRawAccount, evalCase);
  return {
    ...projection,
    phase4bSparseRawAccount: phase4b.sparseRawAccount,
    projectedRawAccount: projection.value,
    derivedSummary: phase4b.derivedSummary
  };
}

export function buildPhase5bCandidatePrompt(evalCase: EvalCase, baseline: AccountExport): string {
  const phase4bPrompt = buildPhase4bCandidatePrompt(evalCase, baseline);
  const candidate = buildPhase5bCandidate(evalCase, baseline);
  if (!candidate.applied) return phase4bPrompt;
  const phase4bJson = serializeAccountExport(candidate.phase4bSparseRawAccount);
  const projectedJson = serializeAccountExport(candidate.projectedRawAccount);
  const markerIndex = phase4bPrompt.indexOf(RAW_ACCOUNT_MARKER);
  if (markerIndex < 0 || phase4bPrompt.indexOf(RAW_ACCOUNT_MARKER, markerIndex + 1) >= 0) throw new Error(`Expected exactly one raw account marker in ${evalCase.id}.`);
  const rawStart = markerIndex + RAW_ACCOUNT_MARKER.length + 1;
  if (phase4bPrompt.slice(rawStart) !== phase4bJson) throw new Error(`Phase 4B raw account suffix changed for ${evalCase.id}.`);
  return `${phase4bPrompt.slice(0, markerIndex)}${TASK_EVIDENCE_PROJECTION_TEXT}\n\n${RAW_ACCOUNT_MARKER}\n${projectedJson}`;
}

function entityMap(rows: any[]): Map<number, any> {
  return new Map(rows.map((row) => [Number(row.id), row]));
}

function changedTopLevelSections(before: AccountExport, after: AccountExport): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => key !== 'characters' && JSON.stringify(before[key]) !== JSON.stringify(after[key]));
}

export function comparePhase5bEvidenceState(before: AccountExport, after: AccountExport, requiredCharacterIds: readonly number[] = []) {
  const beforeById = entityMap(before.characters ?? []);
  const afterById = entityMap(after.characters ?? []);
  const ownedIds = (before.characters ?? []).filter((row: any) => row.is_owned === true).map((row: any) => Number(row.id));
  return {
    ownedCharactersLost: ownedIds.filter((id: number) => !afterById.has(id)).length,
    requiredCharactersLost: requiredCharacterIds.filter((id) => !afterById.has(id)).length,
    unknownPreserveRecordsLost: changedTopLevelSections(before, after).length,
    survivingCharacterMutations: [...afterById].filter(([id, row]) => !isDeepStrictEqual(row, beforeById.get(id))).length
  };
}

export function validatePhase5bCandidate(evalCase: EvalCase, baseline: AccountExport) {
  const candidate = buildPhase5bCandidate(evalCase, baseline);
  const phase4bRehydrated = rehydrateSparseAccordingToSemantics(candidate.phase4bSparseRawAccount);
  const phase5bRehydrated = rehydrateSparseAccordingToSemantics(candidate.projectedRawAccount);
  const beforeById = entityMap(phase4bRehydrated.characters ?? []);
  const afterById = entityMap(phase5bRehydrated.characters ?? []);
  const ownedIds = new Set<number>((phase4bRehydrated.characters ?? []).filter((row: any) => row.is_owned === true).map((row: any) => Number(row.id)));
  const promotedIds = new Set<number>(candidate.promotions.map((row) => row.characterId));
  const requiredIds = new Set<number>([...ownedIds, ...promotedIds]);
  const removedIds = new Set<number>(candidate.removals.map((row) => row.characterId));
  const survivingProgressionRegressions = [...afterById].filter(([id, row]) => {
    const before = beforeById.get(id);
    return ['level', 'awakening_type', 'awakening_level'].some((field) => !isDeepStrictEqual(row[field], before?.[field]));
  }).length;
  const expectedRehydrated = { ...phase4bRehydrated, characters: (phase4bRehydrated.characters ?? []).filter((row: any) => !removedIds.has(Number(row.id))) };
  const authorityBefore = detectAuthorityConflicts(phase4bRehydrated);
  const authorityAfter = detectAuthorityConflicts(phase5bRehydrated);
  const definition = getAiTaskDefinition(evalCase.taskMode);
  const prompt = buildPhase5bCandidatePrompt(evalCase, baseline);
  const taskContractFailures = definition.responseContract.requiredSections.filter((section) => !prompt.includes(section)).length
    + (candidate.applied && !prompt.includes('Only when the projection policy intentionally includes unowned entities') ? 1 : 0);
  const taskEvidencePromptFailures = candidate.applied
    ? [TASK_EVIDENCE_VERSION, 'all account-owned and reference-required character records', 'does not mean no other characters exist globally', 'future_acquisition scope'].filter((marker) => !prompt.includes(marker)).length
    : 0;
  const structural = summarizeStructuralRegressions(phase4bRehydrated, phase5bRehydrated, { character: { owned: 'required', unowned: 'optional' } });
  const evidenceComparison = comparePhase5bEvidenceState(phase4bRehydrated, phase5bRehydrated, [...requiredIds]);
  const counters = {
    ownedCharactersLost: evidenceComparison.ownedCharactersLost,
    requiredCharactersLost: evidenceComparison.requiredCharactersLost,
    unknownPreserveRecordsLost: evidenceComparison.unknownPreserveRecordsLost,
    referenceRequiredCharactersLost: [...promotedIds].filter((id) => !afterById.has(id)).length,
    survivingCharacterMutations: evidenceComparison.survivingCharacterMutations,
    variantRegressions: [...afterById].filter(([id, row]) => row.name !== beforeById.get(id)?.name || row.version !== beforeById.get(id)?.version).length,
    progressionRegressions: survivingProgressionRegressions,
    authorityRegressions: authorityBefore.filter((conflict) => !authorityAfter.some((row) => row.characterId === conflict.characterId && row.domain === conflict.domain)).length,
    fieldSemanticsRegressions: isDeepStrictEqual(phase5bRehydrated, expectedRehydrated) ? 0 : 1,
    summaryInconsistencies: validateDerivedSummary(candidate.derivedSummary, phase4bRehydrated, definition.summaryPolicy).length,
    summaryMutations: serializeDerivedSummary(candidate.derivedSummary) === serializeDerivedSummary(buildPhase4bCandidate(evalCase, baseline).derivedSummary) ? 0 : 1,
    gridRegressions: structural.counters.gridRegressions,
    teamRegressions: structural.counters.teamRegressions,
    referenceRegressions: structural.counters.referenceRegressions,
    slotRegressions: structural.counters.slotRegressions,
    highlanderRegressions: structural.counters.highlanderRegressions,
    taskContractRegressions: taskContractFailures,
    taskEvidencePromptFailures,
    invalidRemovals: candidate.removals.filter((row) => beforeById.get(row.characterId)?.is_owned === true || promotedIds.has(row.characterId)).length
  };
  return {
    candidate,
    phase4bRehydrated,
    phase5bRehydrated,
    structural,
    counters,
    totalRegressions: Object.values(counters).reduce((sum, value) => sum + value, 0),
    metrics: {
      phase4bRawBytes: utf8Bytes(serializeAccountExport(candidate.phase4bSparseRawAccount)),
      phase5bRawBytes: utf8Bytes(serializeAccountExport(candidate.projectedRawAccount)),
      phase4bPromptBytes: utf8Bytes(buildPhase4bCandidatePrompt(evalCase, baseline)),
      phase5bPromptBytes: utf8Bytes(prompt),
      taskEvidenceInstructionBytes: candidate.applied ? utf8Bytes(`${TASK_EVIDENCE_PROJECTION_TEXT}\n\n`) : 0
    }
  };
}
