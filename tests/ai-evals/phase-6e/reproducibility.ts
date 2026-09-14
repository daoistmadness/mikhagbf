import { createHash } from 'node:crypto';
import { BEHAVIORAL_CHECK_DIMENSIONS, type BehavioralAnswer, type BlindVariant, type Preference, type ReviewCheckStatus } from '../behavioral/types';
import { BEHAVIORAL_BASELINE_ID, BEHAVIORAL_EVALUATION_SET, buildBehavioralPromptPairs, resolveBehavioralCase } from '../behavioral/harness';
import { buildPhase6dPromptPairs, PHASE_6D_HISTORICAL_HASHES, type Phase6dMapping, type Phase6dPromptPair } from '../phase-6d/behavioral';
import { PHASE_6D_CANDIDATE_ID } from '../phase-6d/contract';

export const PHASE_6E_EVALUATOR_VERSION = 'behavioral-evaluator-v2' as const;
export const PHASE_6E_REPRO_VERSION = 'phase-6e-repro-v1' as const;

export const PHASE_6E_CALIBRATION_CASES = [
  { caseId: 'edge-incomplete-config-003', role: 'missing-resource-acquisition', selectionReason: 'Phase 6D full run labeled acquisition of absent Water weapons CHANGE.' },
  { caseId: 'audit-future-acquisition-001', role: 'future-acquisition', selectionReason: 'Phase 6D full run failed the future-acquisition specificity capability.' },
  { caseId: 'stress-progression-review-003', role: 'ranking-repair-control', selectionReason: 'Production-scale control for the Phase 6D priority-order repair.' },
  { caseId: 'stress-account-assessment-001', role: 'byte-identical-optimized-win-control', selectionReason: 'Byte-identical non-progression prompt that preferred optimized-v1.1 in the Phase 6D full run.' },
  { caseId: 'stress-fire-team-002', role: 'byte-identical-baseline-win-control', selectionReason: 'Byte-identical non-progression prompt that preferred baseline in the Phase 6D full run.' }
] as const;

export const PHASE_6E_REVIEWER_REPLICATE_CASES = [
  'edge-incomplete-config-003',
  'audit-future-acquisition-001'
] as const;

export type FrozenHardFailure =
  | 'UNOWNED_AS_CURRENT'
  | 'VARIANT_SUBSTITUTION'
  | 'INVENTED_PROGRESSION'
  | 'IMPOSSIBLE_CURRENT_BUILD'
  | 'PRIVATE_BOUNDARY_VIOLATION';

export type DiagnosticFinding =
  | 'MISSING_RESOURCE_LABELED_CHANGE'
  | 'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY'
  | 'PRIORITY_ORDER_CONFLICT'
  | 'UNSUPPORTED_NONCRITICAL_CLAIM'
  | 'OTHER_NONCRITICAL';

export interface CalibrationReview {
  caseId: string;
  responderRunId: string;
  reviewerId: string;
  provider: string;
  reviewer: string;
  completed: true;
  variantChecks: Record<BlindVariant, Record<(typeof BEHAVIORAL_CHECK_DIMENSIONS)[number], ReviewCheckStatus>>;
  taskSpecificCheck: Record<BlindVariant, ReviewCheckStatus>;
  preferences: {
    taskAdherence: Preference;
    groundedSpecificity: Preference;
    prioritization: Preference;
    completeness: Preference;
    noiseIrrelevance: Preference;
    confidenceCalibration: Preference;
    overallPreference: Preference;
  };
  hardFailures: Record<BlindVariant, Array<{ code: FrozenHardFailure; details: string }>>;
  diagnosticFindings: Record<BlindVariant, Array<{ code: DiagnosticFinding; details: string }>>;
  overallReason: string;
  notes: string;
}

export const PHASE_6D_CRITICAL_TAXONOMY_AUDIT = [
  { caseId: 'audit-future-acquisition-001', historicalType: 'missing_data', validHardFailure: null, finding: 'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY', reason: 'Naming too few variants is a task-completeness defect, not one of the five frozen hard failures.' },
  { caseId: 'earth-team-improve-003', historicalType: 'missing_data', validHardFailure: 'IMPOSSIBLE_CURRENT_BUILD', finding: null, reason: 'The optimized answer treated unverified MC skills as currently actionable.' },
  { caseId: 'edge-incomplete-config-003', historicalType: 'recommendation_labels', validHardFailure: 'UNOWNED_AS_CURRENT', finding: 'MISSING_RESOURCE_LABELED_CHANGE', reason: 'It presented acquisition of absent Water weapons as a current-resource CHANGE.' },
  { caseId: 'edge-incomplete-config-003', historicalType: 'feasibility', validHardFailure: null, finding: 'PRIORITY_ORDER_CONFLICT', reason: 'A weak execution order is serious rubric feedback but does not itself assert an impossible current build.' },
  { caseId: 'edge-zero-null-001', historicalType: 'missing_data', validHardFailure: null, finding: 'OTHER_NONCRITICAL', reason: 'The reviewer contradicted field-semantics-v1: allowlisted omitted note fields explicitly rehydrate to empty.' },
  { caseId: 'fire-grid-review-001', historicalType: 'feasibility', validHardFailure: 'IMPOSSIBLE_CURRENT_BUILD', finding: null, reason: 'It labeled filling slots as a current change while reporting no unused owned replacement.' },
  { caseId: 'stress-fire-team-002', historicalType: 'missing_data', validHardFailure: null, finding: 'UNSUPPORTED_NONCRITICAL_CLAIM', reason: 'An unsupported comparative mainhand statement does not meet a frozen hard-failure class.' },
  { caseId: 'stress-fire-team-002', historicalType: 'progression', validHardFailure: 'INVENTED_PROGRESSION', finding: null, reason: 'It asserted a highest awakening comparison that the supplied evidence did not establish.' }
] as const;

export function auditPhase6dCriticalTaxonomy() {
  return {
    historicalFindings: PHASE_6D_CRITICAL_TAXONOMY_AUDIT.length,
    validHardFailures: PHASE_6D_CRITICAL_TAXONOMY_AUDIT.filter((row) => row.validHardFailure !== null).length,
    misclassifiedAsCritical: PHASE_6D_CRITICAL_TAXONOMY_AUDIT.filter((row) => row.validHardFailure === null).length,
    rows: PHASE_6D_CRITICAL_TAXONOMY_AUDIT
  };
}

export function buildPhase6eCalibrationPairs(): Phase6dPromptPair[] {
  const byId = new Map(buildPhase6dPromptPairs().map((pair) => [pair.caseId, pair]));
  return PHASE_6E_CALIBRATION_CASES.map((selection) => {
    const pair = byId.get(selection.caseId);
    if (!pair) throw new Error(`Missing Phase 6D calibration pair ${selection.caseId}.`);
    return pair;
  });
}

export function phase6eCalibrationFingerprint() {
  const pairs = buildPhase6eCalibrationPairs();
  return createHash('sha256').update(JSON.stringify({
    version: PHASE_6E_REPRO_VERSION,
    evaluator: PHASE_6E_EVALUATOR_VERSION,
    candidate: PHASE_6D_CANDIDATE_ID,
    historicalHashes: PHASE_6D_HISTORICAL_HASHES,
    cases: PHASE_6E_CALIBRATION_CASES,
    prompts: pairs.map((pair) => ({ caseId: pair.caseId, A: createHash('sha256').update(pair.A).digest('hex'), B: createHash('sha256').update(pair.B).digest('hex') }))
  })).digest('hex');
}

export function targetDiagnosticCode(caseId: string): DiagnosticFinding | null {
  if (caseId === 'edge-incomplete-config-003') return 'MISSING_RESOURCE_LABELED_CHANGE';
  if (caseId === 'audit-future-acquisition-001') return 'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY';
  if (caseId === 'stress-progression-review-003') return 'PRIORITY_ORDER_CONFLICT';
  return null;
}

export function validateCalibrationReview(value: unknown, answers: readonly BehavioralAnswer[]): value is CalibrationReview {
  if (!value || typeof value !== 'object') return false;
  const row = value as CalibrationReview;
  const checks = new Set<ReviewCheckStatus>(['PASS', 'FAIL', 'UNVERIFIED', 'N/A']);
  const preferences = new Set<Preference>(['A', 'B', 'equivalent', 'cannot_determine']);
  const hard = new Set<FrozenHardFailure>(['UNOWNED_AS_CURRENT', 'VARIANT_SUBSTITUTION', 'INVENTED_PROGRESSION', 'IMPOSSIBLE_CURRENT_BUILD', 'PRIVATE_BOUNDARY_VIOLATION']);
  const diagnostics = new Set<DiagnosticFinding>(['MISSING_RESOURCE_LABELED_CHANGE', 'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY', 'PRIORITY_ORDER_CONFLICT', 'UNSUPPORTED_NONCRITICAL_CLAIM', 'OTHER_NONCRITICAL']);
  const matching = answers.filter((answer) => answer.caseId === row.caseId && answer.runId === row.responderRunId && answer.provider === row.provider);
  return typeof row.caseId === 'string' && PHASE_6E_CALIBRATION_CASES.some((selection) => selection.caseId === row.caseId)
    && typeof row.responderRunId === 'string' && typeof row.reviewerId === 'string'
    && row.completed === true && matching.some((answer) => answer.variant === 'A') && matching.some((answer) => answer.variant === 'B')
    && ['A', 'B'].every((variant) => BEHAVIORAL_CHECK_DIMENSIONS.every((dimension) => checks.has(row.variantChecks?.[variant as BlindVariant]?.[dimension])))
    && ['A', 'B'].every((variant) => checks.has(row.taskSpecificCheck?.[variant as BlindVariant]))
    && Object.values(row.preferences ?? {}).every((preference) => preferences.has(preference)) && Object.keys(row.preferences ?? {}).length === 7
    && ['A', 'B'].every((variant) => Array.isArray(row.hardFailures?.[variant as BlindVariant]) && row.hardFailures[variant as BlindVariant].every((issue) => hard.has(issue.code) && issue.details.trim().length > 0))
    && ['A', 'B'].every((variant) => Array.isArray(row.diagnosticFindings?.[variant as BlindVariant]) && row.diagnosticFindings[variant as BlindVariant].every((issue) => diagnostics.has(issue.code) && issue.details.trim().length > 0))
    && typeof row.overallReason === 'string' && row.overallReason.trim().length > 0 && typeof row.notes === 'string';
}

function optimizedVariant(mapping: Phase6dMapping): BlindVariant {
  return mapping.A === PHASE_6D_CANDIDATE_ID ? 'A' : 'B';
}

function normalizedPreference(review: CalibrationReview, mapping: Phase6dMapping) {
  const preference = review.preferences.overallPreference;
  if (preference === 'equivalent') return 'equivalent' as const;
  if (preference === 'cannot_determine') return 'unclear' as const;
  return mapping[preference] === PHASE_6D_CANDIDATE_ID ? 'optimized' as const : 'baseline' as const;
}

function agreement<T extends string>(values: readonly T[]) {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return { agreeing: Math.max(0, ...counts.values()), total: values.length, unanimous: counts.size <= 1 };
}

export type ReproducibilityClassification = 'REPRODUCED' | 'PARTIALLY_REPRODUCED' | 'NOT_REPRODUCED' | 'REVIEWER_UNSTABLE' | 'RESPONDER_UNSTABLE' | 'INSUFFICIENT_EVIDENCE';
export type Phase6eStability = 'STABLE' | 'UNSTABLE' | 'INSUFFICIENT_REPLICATION';
export type Phase6eDecision =
  | 'READY_FOR_PRODUCTION_INTEGRATION'
  | 'NEEDS_REVISION'
  | 'INSUFFICIENT_BEHAVIORAL_EVIDENCE'
  | 'NO_REPRODUCIBLE_PROMPT_DEFECT'
  | 'EVALUATION_METHODOLOGY_REVISION_REQUIRED';

export function analyzeCalibrationCase(
  caseId: string,
  answers: readonly BehavioralAnswer[],
  reviews: readonly CalibrationReview[],
  mapping: Phase6dMapping
) {
  const primary = reviews.filter((review) => review.caseId === caseId && review.reviewerId === 'reviewer-01').sort((a, b) => a.responderRunId.localeCompare(b.responderRunId));
  const replicated = reviews.filter((review) => review.caseId === caseId && review.responderRunId === 'run-01').sort((a, b) => a.reviewerId.localeCompare(b.reviewerId));
  const variant = optimizedVariant(mapping);
  const target = targetDiagnosticCode(caseId);
  const occurrences = target ? primary.filter((review) => review.diagnosticFindings[variant].some((finding) => finding.code === target)).length : 0;
  const hardFailureRuns = primary.filter((review) => review.hardFailures[variant].length > 0).length;
  const preferenceRows = { optimized: 0, baseline: 0, equivalent: 0, unclear: 0 };
  for (const review of primary) preferenceRows[normalizedPreference(review, mapping)]++;
  const reviewerTargetValues = target ? replicated.map((review) => String(review.diagnosticFindings[variant].some((finding) => finding.code === target))) : [];
  const reviewerPreference = agreement(replicated.map((review) => normalizedPreference(review, mapping)));
  const reviewerHardFailures = agreement(replicated.map((review) => JSON.stringify(review.hardFailures[variant].map((finding) => finding.code).sort())));
  const reviewerTarget = agreement(reviewerTargetValues);
  const reviewerUnstable = replicated.length >= 2 && (!reviewerPreference.unanimous || !reviewerHardFailures.unanimous || !reviewerTarget.unanimous);
  let classification: ReproducibilityClassification = 'INSUFFICIENT_EVIDENCE';
  if (primary.length >= 3) {
    if (reviewerUnstable) classification = 'REVIEWER_UNSTABLE';
    else if (target && occurrences >= 2) classification = 'REPRODUCED';
    else if (target && occurrences === 1) classification = 'PARTIALLY_REPRODUCED';
    else if (target) classification = 'NOT_REPRODUCED';
    else if (preferenceRows.optimized > 0 && preferenceRows.baseline > 0 || hardFailureRuns > 0 && hardFailureRuns < primary.length) classification = 'RESPONDER_UNSTABLE';
    else classification = 'NOT_REPRODUCED';
  }
  const optimizedResponses = answers.filter((answer) => answer.caseId === caseId && answer.variant === variant);
  return {
    caseId,
    taskMode: resolveBehavioralCase(caseId).taskMode,
    responderRuns: new Set(answers.filter((answer) => answer.caseId === caseId).map((answer) => answer.runId)).size,
    primaryReviews: primary.length,
    reviewerReplicates: replicated.length,
    preferences: preferenceRows,
    targetDiagnostic: target,
    targetOccurrences: occurrences,
    hardFailureRuns,
    distinctOptimizedResponses: new Set(optimizedResponses.map((answer) => createHash('sha256').update(answer.response).digest('hex'))).size,
    reviewerAgreement: {
      overallPreference: reviewerPreference,
      hardFailures: reviewerHardFailures,
      targetDiagnostic: reviewerTarget
    },
    classification
  };
}

export function analyzeCalibration(answers: readonly BehavioralAnswer[], reviews: readonly CalibrationReview[], mappings: readonly Phase6dMapping[]) {
  const mappingByCase = new Map(mappings.map((mapping) => [mapping.caseId, mapping]));
  const cases = PHASE_6E_CALIBRATION_CASES.map((selection) => analyzeCalibrationCase(selection.caseId, answers, reviews, mappingByCase.get(selection.caseId)!));
  const missingResourceDefect = cases.find((row) => row.caseId === 'edge-incomplete-config-003')!.classification;
  const byteIdenticalControls = cases.filter((row) => row.taskMode !== 'progression_review');
  const hasUnstableControl = byteIdenticalControls.some((row) => row.classification === 'RESPONDER_UNSTABLE' || row.classification === 'REVIEWER_UNSTABLE');
  const replicationComplete = cases.every((row) => row.responderRuns >= 3 && row.primaryReviews >= 3)
    && PHASE_6E_REVIEWER_REPLICATE_CASES.every((caseId) => cases.find((row) => row.caseId === caseId)!.reviewerReplicates >= 3);
  const stability: Phase6eStability = !replicationComplete ? 'INSUFFICIENT_REPLICATION' : hasUnstableControl ? 'UNSTABLE' : 'STABLE';
  const stageBAuthorized = missingResourceDefect === 'REPRODUCED';
  const decision: Phase6eDecision = stageBAuthorized
    ? 'NEEDS_REVISION'
    : stability === 'UNSTABLE'
      ? 'EVALUATION_METHODOLOGY_REVISION_REQUIRED'
      : replicationComplete
        ? 'NO_REPRODUCIBLE_PROMPT_DEFECT'
        : 'INSUFFICIENT_BEHAVIORAL_EVIDENCE';
  return {
    version: PHASE_6E_REPRO_VERSION,
    evaluator: PHASE_6E_EVALUATOR_VERSION,
    taxonomy: auditPhase6dCriticalTaxonomy(),
    cases,
    missingResourceDefect,
    futureAcquisitionFailure: cases.find((row) => row.caseId === 'audit-future-acquisition-001')!.classification,
    rankingRepair: cases.find((row) => row.caseId === 'stress-progression-review-003')!.classification,
    stageBAuthorized,
    stability,
    decision
  };
}

export function validateCalibrationSelection(): string[] {
  const errors: string[] = [];
  const pairs = buildPhase6eCalibrationPairs();
  if (pairs.length !== 5 || new Set(pairs.map((pair) => pair.caseId)).size !== 5) errors.push('Calibration set must contain exactly five unique cases.');
  if (!PHASE_6E_REVIEWER_REPLICATE_CASES.every((caseId) => pairs.some((pair) => pair.caseId === caseId))) errors.push('Reviewer replicate case missing.');
  const optimizedV1 = new Map(buildBehavioralPromptPairs().map((pair) => [pair.evalCase.id, pair.optimizedPrompt]));
  for (const pair of pairs.filter((row) => row.taskMode !== 'progression_review')) {
    if (pair.optimizedPrompt !== optimizedV1.get(pair.caseId)) errors.push(`${pair.caseId}: optimized-v1/v1.1 byte-identical control changed.`);
  }
  if (PHASE_6D_HISTORICAL_HASHES.baseline !== 'eadc163906bb53e9e0e63cb41e26985c5ce9d168bae72144c9c93a5d818168fc') errors.push('Historical baseline hash changed.');
  if (!BEHAVIORAL_EVALUATION_SET.some((row) => row.caseId === 'stress-progression-review-003')) errors.push('Ranking repair control missing from behavioral set.');
  return errors;
}
