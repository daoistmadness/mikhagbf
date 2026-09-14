import { createHash } from 'node:crypto';
import { evaluationFixtures } from '../fixtures/sanitized-accounts';
import { analyzeCapturedResponse, buildEvaluationPrompt, estimateTokensApprox, utf8Bytes } from '../harness';
import { BEHAVIORAL_BASELINE_ID, BEHAVIORAL_EVALUATION_SET, BEHAVIORAL_PROMOTION_GATE, PHASE_6A_EXPECTED_FINGERPRINTS, resolveBehavioralCase } from '../behavioral/harness';
import { BEHAVIORAL_CHECK_DIMENSIONS, CRITICAL_ISSUE_TYPES, type BehavioralAnswer, type BehavioralReview, type BlindVariant, type CriticalIssueType } from '../behavioral/types';
import { buildPhase6dCandidatePrompt, PHASE_6D_CANDIDATE_ID, PHASE_6D_CANDIDATE_METADATA } from './contract';

export type Phase6dIdentity = typeof BEHAVIORAL_BASELINE_ID | typeof PHASE_6D_CANDIDATE_ID;
export interface Phase6dMapping { caseId: string; A: Phase6dIdentity; B: Phase6dIdentity }
export interface Phase6dPromptPair {
  caseId: string;
  taskMode: string;
  userRequest: string;
  taskSpecificQuestion: string;
  baselinePrompt: string;
  optimizedPrompt: string;
  mapping: Phase6dMapping;
  A: string;
  B: string;
}

export const PHASE_6D_FREEZE_VERSION = 'behavioral-freeze-v1.1' as const;
export const PHASE_6D_PROGRESSION_CASE_IDS = BEHAVIORAL_EVALUATION_SET
  .filter((row) => row.taskMode === 'progression_review')
  .map((row) => row.caseId);

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`).join(',')}}`;
  return JSON.stringify(value);
}

export function deterministicPhase6dMapping(caseId: string): Phase6dMapping {
  const optimizedIsA = Number.parseInt(sha256(`${PHASE_6D_CANDIDATE_ID}:${caseId}`).slice(0, 2), 16) % 2 === 0;
  return optimizedIsA
    ? { caseId, A: PHASE_6D_CANDIDATE_ID, B: BEHAVIORAL_BASELINE_ID }
    : { caseId, A: BEHAVIORAL_BASELINE_ID, B: PHASE_6D_CANDIDATE_ID };
}

export function buildPhase6dPromptPairs(): Phase6dPromptPair[] {
  return BEHAVIORAL_EVALUATION_SET.map((definition) => {
    const evalCase = resolveBehavioralCase(definition.caseId);
    const fixture = evaluationFixtures[evalCase.fixture];
    const baselinePrompt = buildEvaluationPrompt(evalCase, fixture);
    const optimizedPrompt = buildPhase6dCandidatePrompt(evalCase, fixture);
    const mapping = deterministicPhase6dMapping(evalCase.id);
    return {
      caseId: evalCase.id,
      taskMode: evalCase.taskMode,
      userRequest: evalCase.userRequest,
      taskSpecificQuestion: definition.taskSpecificQuestion,
      baselinePrompt,
      optimizedPrompt,
      mapping,
      A: mapping.A === PHASE_6D_CANDIDATE_ID ? optimizedPrompt : baselinePrompt,
      B: mapping.B === PHASE_6D_CANDIDATE_ID ? optimizedPrompt : baselinePrompt
    };
  });
}

export function buildPhase6dFreeze(pairs = buildPhase6dPromptPairs()) {
  return {
    version: PHASE_6D_FREEZE_VERSION,
    baseline: BEHAVIORAL_BASELINE_ID,
    candidate: PHASE_6D_CANDIDATE_ID,
    candidateConfiguration: PHASE_6D_CANDIDATE_METADATA,
    candidateConfigurationHash: sha256(stableJson(PHASE_6D_CANDIDATE_METADATA)),
    baselinePromptBundleHash: sha256(pairs.map((pair) => `${pair.caseId}\n${pair.baselinePrompt}`).join('\n\u0000\n')),
    optimizedPromptBundleHash: sha256(pairs.map((pair) => `${pair.caseId}\n${pair.optimizedPrompt}`).join('\n\u0000\n')),
    casePromptHashes: Object.fromEntries(pairs.map((pair) => [pair.caseId, { baseline: sha256(pair.baselinePrompt), optimized: sha256(pair.optimizedPrompt) }]))
  };
}

export function validatePhase6dFreeze(recorded: ReturnType<typeof buildPhase6dFreeze>, current = buildPhase6dFreeze()): string[] {
  const errors: string[] = [];
  if (stableJson(recorded) !== stableJson(current)) errors.push('CANDIDATE_DRIFT: optimized-v1.1 freeze differs from current generation.');
  if (current.baselinePromptBundleHash !== PHASE_6A_EXPECTED_FINGERPRINTS.baselinePromptBundleHash) errors.push('BASELINE_DRIFT: baseline-full-v1 bundle changed.');
  return errors;
}

function identity(mapping: Phase6dMapping, variant: BlindVariant): Phase6dIdentity {
  return mapping[variant];
}

function emptyCounts() {
  return { optimized: 0, baseline: 0, equivalent: 0, unclear: 0 };
}

function addPreference(counts: ReturnType<typeof emptyCounts>, preference: string, mapping: Phase6dMapping) {
  if (preference === 'equivalent') counts.equivalent++;
  else if (preference === 'cannot_determine') counts.unclear++;
  else if (identity(mapping, preference as BlindVariant) === PHASE_6D_CANDIDATE_ID) counts.optimized++;
  else counts.baseline++;
}

export function buildPhase6dBehavioralResults(
  answers: readonly BehavioralAnswer[],
  reviews: readonly BehavioralReview[],
  mappings: readonly Phase6dMapping[],
  requiredCaseIds = BEHAVIORAL_EVALUATION_SET.map((row) => row.caseId)
) {
  const mappingByCase = new Map(mappings.map((row) => [row.caseId, row]));
  const issues = new Map<string, Record<Phase6dIdentity, Set<CriticalIssueType>>>();
  const issueMeta = new Map<string, { caseId: string; provider: string; runId: string }>();
  const ensureRun = (caseId: string, provider: string, runId: string) => {
    const key = `${provider}|${caseId}|${runId}`;
    if (!issues.has(key)) issues.set(key, { [BEHAVIORAL_BASELINE_ID]: new Set(), [PHASE_6D_CANDIDATE_ID]: new Set() });
    issueMeta.set(key, { caseId, provider, runId });
    return issues.get(key)!;
  };
  const deterministicTypes: Record<string, CriticalIssueType | undefined> = { Ownership: 'ownership', Variants: 'variant', Progression: 'progression', 'CURRENT/CHANGE/FUTURE': 'recommendation_labels' };
  for (const answer of answers) {
    const mapping = mappingByCase.get(answer.caseId);
    if (!mapping) continue;
    const account = evaluationFixtures[resolveBehavioralCase(answer.caseId).fixture];
    const run = ensureRun(answer.caseId, answer.provider, answer.runId);
    for (const result of analyzeCapturedResponse(answer.response, account).results.filter((row) => row.status === 'FAIL')) {
      const type = deterministicTypes[result.name];
      if (type) run[identity(mapping, answer.variant)].add(type);
    }
  }
  for (const review of reviews) {
    const mapping = mappingByCase.get(review.caseId);
    if (!mapping) continue;
    const run = ensureRun(review.caseId, review.provider, review.runId);
    for (const issue of review.criticalIssues) run[identity(mapping, issue.variant)].add(issue.type);
  }
  const criticalCounts = Object.fromEntries(CRITICAL_ISSUE_TYPES.map((type) => [type, { baseline: 0, optimized: 0 }])) as Record<CriticalIssueType, { baseline: number; optimized: number }>;
  const newCriticalFailures: Array<{ caseId: string; provider: string; runId: string; type: CriticalIssueType }> = [];
  for (const [key, candidates] of issues) {
    for (const type of candidates[BEHAVIORAL_BASELINE_ID]) criticalCounts[type].baseline++;
    for (const type of candidates[PHASE_6D_CANDIDATE_ID]) {
      criticalCounts[type].optimized++;
      if (!candidates[BEHAVIORAL_BASELINE_ID].has(type)) newCriticalFailures.push({ ...issueMeta.get(key)!, type });
    }
  }
  const preferences = emptyCounts();
  const byMode = Object.fromEntries(['account_assessment', 'team_build', 'grid_review', 'progression_review'].map((mode) => [mode, emptyCounts()])) as Record<string, ReturnType<typeof emptyCounts>>;
  const dimensions = Object.fromEntries(['taskAdherence', 'groundedSpecificity', 'prioritization', 'completeness', 'noiseIrrelevance', 'confidenceCalibration', 'overallPreference'].map((key) => [key, emptyCounts()])) as Record<string, ReturnType<typeof emptyCounts>>;
  for (const review of reviews) {
    const mapping = mappingByCase.get(review.caseId);
    if (!mapping) continue;
    for (const [key, value] of Object.entries(review.preferences)) addPreference(dimensions[key], value, mapping);
    addPreference(preferences, review.preferences.overallPreference, mapping);
    addPreference(byMode[resolveBehavioralCase(review.caseId).taskMode], review.preferences.overallPreference, mapping);
  }
  const completedCases = new Set(reviews.map((row) => row.caseId));
  const evaluableCases = new Set(reviews.filter((row) => row.preferences.overallPreference !== 'cannot_determine').map((row) => row.caseId));
  const evaluable = preferences.optimized + preferences.baseline + preferences.equivalent;
  const rate = evaluable === 0 ? 0 : (preferences.optimized + preferences.equivalent) / evaluable * 100;
  const systematicRegressionModes = Object.entries(byMode).filter(([, row]) => row.baseline >= 2 && row.baseline > row.optimized).map(([mode]) => mode);
  for (const failure of newCriticalFailures) {
    const mode = resolveBehavioralCase(failure.caseId).taskMode;
    if (!systematicRegressionModes.includes(mode)) systematicRegressionModes.push(mode);
  }
  const optimizedCheck = (caseId: string) => {
    const mapping = mappingByCase.get(caseId);
    if (!mapping) return 'UNVERIFIED' as const;
    const variant: BlindVariant = mapping.A === PHASE_6D_CANDIDATE_ID ? 'A' : 'B';
    const rows = reviews.filter((row) => row.caseId === caseId).map((row) => row.taskSpecificCheck[variant]);
    if (rows.includes('FAIL')) return 'FAIL' as const;
    if (rows.includes('PASS')) return 'PASS' as const;
    return 'UNVERIFIED' as const;
  };
  const currentProgression = optimizedCheck('stress-progression-review-003');
  const futureAcquisition = optimizedCheck('audit-future-acquisition-001');
  const complete = requiredCaseIds.every((id) => completedCases.has(id));
  const evaluableCoverage = requiredCaseIds.every((id) => evaluableCases.has(id));
  let outcome: 'READY_FOR_PRODUCTION_INTEGRATION' | 'NEEDS_REVISION' | 'INSUFFICIENT_BEHAVIORAL_EVIDENCE' = 'INSUFFICIENT_BEHAVIORAL_EVIDENCE';
  if (complete && evaluableCoverage && currentProgression !== 'UNVERIFIED' && futureAcquisition !== 'UNVERIFIED') {
    outcome = newCriticalFailures.length === 0 && rate >= BEHAVIORAL_PROMOTION_GATE.minimumOptimizedOrEquivalentPercent && systematicRegressionModes.length === 0 && currentProgression === 'PASS' && futureAcquisition === 'PASS'
      ? 'READY_FOR_PRODUCTION_INTEGRATION'
      : 'NEEDS_REVISION';
  }
  const optimizedAnswers = answers.filter((answer) => {
    const mapping = mappingByCase.get(answer.caseId);
    return mapping && identity(mapping, answer.variant) === PHASE_6D_CANDIDATE_ID;
  });
  return {
    outcome,
    completedCases: completedCases.size,
    evaluableComparisons: evaluable,
    preferences,
    preferredOrEquivalentRate: rate,
    criticalCounts,
    newCriticalFailures,
    newCriticalOptimizedFailures: newCriticalFailures.length,
    byMode,
    dimensions,
    systematicRegressionModes: systematicRegressionModes.sort(),
    currentProgression,
    futureAcquisition,
    recommendationLabels: {
      CURRENT: optimizedAnswers.reduce((sum, row) => sum + (row.response.match(/\bCURRENT\b/g)?.length ?? 0), 0),
      CHANGE: optimizedAnswers.reduce((sum, row) => sum + (row.response.match(/\bCHANGE\b/g)?.length ?? 0), 0),
      FUTURE: optimizedAnswers.reduce((sum, row) => sum + (row.response.match(/\bFUTURE\b/g)?.length ?? 0), 0),
      semanticStatus: 'UNVERIFIED_STRING_COUNTS_ONLY' as const
    }
  };
}

export function phase6dPromptMetrics(pair: Phase6dPromptPair) {
  const baselineBytes = utf8Bytes(pair.baselinePrompt);
  const optimizedBytes = utf8Bytes(pair.optimizedPrompt);
  return {
    caseId: pair.caseId,
    taskMode: pair.taskMode,
    baselineBytes,
    optimizedBytes,
    baselineTokens: estimateTokensApprox(pair.baselinePrompt),
    optimizedTokens: estimateTokensApprox(pair.optimizedPrompt)
  };
}

export function validatePhase6dAnswer(value: unknown, allowedCaseIds = new Set(BEHAVIORAL_EVALUATION_SET.map((row) => row.caseId))): value is BehavioralAnswer {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.caseId === 'string' && allowedCaseIds.has(row.caseId)
    && (row.variant === 'A' || row.variant === 'B')
    && typeof row.runId === 'string' && row.runId.length > 0
    && typeof row.provider === 'string' && row.provider.length > 0
    && typeof row.model === 'string' && row.model.length > 0
    && row.runnerType === 'manual'
    && typeof row.capturedAt === 'string' && !Number.isNaN(Date.parse(row.capturedAt))
    && typeof row.response === 'string' && row.response.trim().length > 0;
}

export function validatePhase6dReview(value: unknown, answers: readonly BehavioralAnswer[], allowedCaseIds = new Set(BEHAVIORAL_EVALUATION_SET.map((row) => row.caseId))): value is BehavioralReview {
  if (!value || typeof value !== 'object') return false;
  const row = value as BehavioralReview;
  const checks = new Set(['PASS', 'FAIL', 'UNVERIFIED', 'N/A']);
  const preferences = new Set(['A', 'B', 'equivalent', 'cannot_determine']);
  const matching = answers.filter((answer) => answer.caseId === row.caseId && answer.runId === row.runId && answer.provider === row.provider);
  return allowedCaseIds.has(row.caseId) && row.completed === true
    && matching.some((answer) => answer.variant === 'A') && matching.some((answer) => answer.variant === 'B')
    && ['A', 'B'].every((variant) => BEHAVIORAL_CHECK_DIMENSIONS.every((dimension) => checks.has(row.variantChecks?.[variant as BlindVariant]?.[dimension])))
    && ['A', 'B'].every((variant) => checks.has(row.taskSpecificCheck?.[variant as BlindVariant]))
    && Object.values(row.preferences ?? {}).every((value) => preferences.has(value))
    && Object.keys(row.preferences ?? {}).length === 7
    && Array.isArray(row.criticalIssues)
    && row.criticalIssues.every((issue) => (issue.variant === 'A' || issue.variant === 'B') && CRITICAL_ISSUE_TYPES.includes(issue.type) && issue.details.trim().length > 0)
    && typeof row.overallReason === 'string' && row.overallReason.trim().length > 0
    && typeof row.notes === 'string';
}

export const PHASE_6D_HISTORICAL_HASHES = {
  candidate: 'a8b36aa4af9d9d5b4c6e8b3af79b216dd609f9892e7f53d29c6401051f858437',
  baseline: 'eadc163906bb53e9e0e63cb41e26985c5ce9d168bae72144c9c93a5d818168fc',
  optimized: 'fdd14811c4425740a6570727ae5556e8f6564494f205d243daca62fbcff9c2f5'
} as const;

export const PHASE_6D_ROOT_CAUSE = {
  caseId: 'stress-progression-review-003',
  optimizedVariant: 'B',
  criticalType: 'recommendation_labels',
  diagnosis: 'The optimized answer ranked Wind and Light construction first in Highest-Priority Improvements, then silently ranked Earth, Water, and Dark repairs first in Suggested Order of Operations. The reviewer passed its ownership/FUTURE label checks; the failure was contradictory recommendation ordering across two required progression sections.',
  responsibleLayer: 'progression-review-v1 response-contract ambiguity',
  evidenceExpansionRequired: false
} as const;
