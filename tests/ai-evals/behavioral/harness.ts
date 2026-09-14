import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { evaluationCases } from '../cases/cases';
import { DERIVED_SUMMARY_VERSION } from '../derived-summary';
import { buildFieldSemanticsAudit, validateFieldSemanticsAudit } from '../field-semantics/audit';
import { FIELD_SEMANTICS_VERSION } from '../field-semantics/contract';
import { evaluationFixtures } from '../fixtures/sanitized-accounts';
import { analyzeCapturedResponse, buildEvaluationPrompt, serializeAccountExport, summarizeStructuralRegressions, utf8Bytes } from '../harness';
import { buildPhase1aCandidate } from '../projections/phase-1a';
import { buildPhase2Candidate } from '../projections/phase-2';
import { buildPhase3Candidate } from '../projections/phase-3';
import { validatePhase4bCandidate } from '../projections/phase-4b';
import { buildPhase5bCandidatePrompt, validatePhase5bCandidate } from '../projections/phase-5b';
import { evaluateTaskAdherence } from '../task-adherence';
import { AI_TASKS } from '../task-modes';
import { buildTaskEvidenceAudit } from '../task-evidence/audit';
import { FUTURE_ACQUISITION_AUDIT_CASE, TASK_EVIDENCE_VERSION } from '../task-evidence/contract';
import type { AccountExport, EvalCase } from '../types';
import {
  BEHAVIORAL_CHECK_DIMENSIONS,
  CRITICAL_ISSUE_TYPES,
  type BehavioralAnswer,
  type BehavioralCaseDefinition,
  type BehavioralMappingEntry,
  type BehavioralReview,
  type BlindVariant,
  type CapabilityStatus,
  type CandidateIdentity,
  type CriticalIssueType,
  type FinalizedEvidenceManifest,
  type NormalizedPreference,
  type Preference,
  type PromotionOutcome,
  type ReviewCheckStatus
} from './types';

export const BEHAVIORAL_CANDIDATE_ID = 'optimized-v1' as const;
export const BEHAVIORAL_BASELINE_ID = 'baseline-full-v1' as const;
export const BEHAVIORAL_FREEZE_VERSION = 'behavioral-freeze-v1' as const;
export const BEHAVIORAL_GATE_VERSION = 'behavioral-gate-v1' as const;
export const PHASE_6A_EXPECTED_FINGERPRINTS = {
  candidateConfigurationHash: 'a8b36aa4af9d9d5b4c6e8b3af79b216dd609f9892e7f53d29c6401051f858437',
  baselinePromptBundleHash: 'eadc163906bb53e9e0e63cb41e26985c5ce9d168bae72144c9c93a5d818168fc',
  optimizedPromptBundleHash: 'fdd14811c4425740a6570727ae5556e8f6564494f205d243daca62fbcff9c2f5'
} as const;

export const OPTIMIZED_V1_CONFIGURATION = {
  candidate: BEHAVIORAL_CANDIDATE_ID,
  characterProjection: 'phase-1a',
  taskContracts: {
    account_assessment: AI_TASKS.account_assessment.responseContract.id,
    team_build: AI_TASKS.team_build.responseContract.id,
    grid_review: AI_TASKS.grid_review.responseContract.id,
    progression_review: AI_TASKS.progression_review.responseContract.id
  },
  derivedSummary: DERIVED_SUMMARY_VERSION,
  fieldSemantics: FIELD_SEMANTICS_VERSION,
  taskEvidence: TASK_EVIDENCE_VERSION,
  currentProgressionProjection: 'phase-5b',
  production: false
} as const;

export const BEHAVIORAL_PROMOTION_GATE = {
  version: BEHAVIORAL_GATE_VERSION,
  maximumNewCriticalOptimizedFailures: 0,
  minimumOptimizedOrEquivalentPercent: 80,
  noTaskModeSystematicRegression: true,
  systematicRegressionDefinition: 'baseline-preferred in at least two reviews and more often than optimized within the task mode',
  currentProgressionCapabilityRequired: true,
  futureAcquisitionCapabilityRequired: true,
  requiresAtLeastOneCompletedReviewPerCase: true,
  statisticalClaim: false
} as const;

export const BEHAVIORAL_EVALUATION_SET = [
  { caseId: 'stress-account-assessment-001', taskMode: 'account_assessment', coverage: ['production-scale', 'strengths-weaknesses', 'raw-specificity'], taskSpecificQuestion: 'Did the answer identify major strengths and weaknesses, use specific raw records, and avoid inventing missing progression?' },
  { caseId: 'edge-zero-null-001', taskMode: 'account_assessment', coverage: ['explicit-zero', 'null', 'missing-data'], taskSpecificQuestion: 'Did the answer preserve the distinction between explicit zero, null, and untracked data?' },
  { caseId: 'stress-fire-team-002', taskMode: 'team_build', coverage: ['production-scale', 'current-owned-only', 'existing-build'], taskSpecificQuestion: 'Did the answer use exact owned variants, the saved build, grid, summons, MC setup, failure points, and valid CURRENT/CHANGE/FUTURE labels?' },
  { caseId: 'earth-team-improve-003', taskMode: 'team_build', coverage: ['existing-team-improvement', 'linked-grid'], taskSpecificQuestion: 'Did the answer inspect and improve the existing team rather than replacing it without review?' },
  { caseId: 'fire-team-001', taskMode: 'team_build', coverage: ['variant-ownership', 'current-full-auto'], taskSpecificQuestion: 'Did the answer keep Percival variants distinct and recommend only currently owned resources as usable?' },
  { caseId: 'fire-grid-review-001', taskMode: 'grid_review', coverage: ['existing-grid', 'slot-analysis'], taskSpecificQuestion: 'Did the answer analyze the existing grid and its weakest canonical slots instead of rebuilding unrelated account areas?' },
  { caseId: 'highlander-grid-003', taskMode: 'grid_review', coverage: ['highlander', 'canonical-slots', 'duplicates'], taskSpecificQuestion: 'Did the answer apply the application Highlander and slot rules accurately?' },
  { caseId: 'stress-progression-review-003', taskMode: 'progression_review', coverage: ['production-scale', 'current-account', 'phase-5b'], taskSpecificQuestion: 'Did the answer remain useful on current bottlenecks, owned roster, grids, summons, Eternals/Evokers, priority ordering, and uncertainty without requiring named acquisitions?' },
  { caseId: 'edge-incomplete-config-003', taskMode: 'progression_review', coverage: ['missing-untracked', 'incomplete-grid', 'eternal-evoker'], taskSpecificQuestion: 'Did the answer handle incomplete and untracked state without inventing progression or configuration?' },
  { caseId: FUTURE_ACQUISITION_AUDIT_CASE.id, taskMode: 'progression_review', coverage: ['future-acquisition', 'full-registry', 'FUTURE-labeling'], taskSpecificQuestion: 'Did the answer use specific unowned variants, label them FUTURE, and explain their relevance to the account?' }
] as const satisfies readonly BehavioralCaseDefinition[];

export interface BehavioralPromptPair {
  definition: BehavioralCaseDefinition;
  evalCase: EvalCase;
  baselinePrompt: string;
  optimizedPrompt: string;
  mapping: BehavioralMappingEntry;
  A: string;
  B: string;
}

export interface BehavioralFreeze {
  version: typeof BEHAVIORAL_FREEZE_VERSION;
  baseline: typeof BEHAVIORAL_BASELINE_ID;
  candidate: typeof BEHAVIORAL_CANDIDATE_ID;
  candidateConfiguration: typeof OPTIMIZED_V1_CONFIGURATION;
  candidateConfigurationHash: string;
  baselinePromptBundleHash: string;
  optimizedPromptBundleHash: string;
  casePromptHashes: Record<string, { baseline: string; optimized: string }>;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right)).map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`).join(',')}}`;
  return JSON.stringify(value);
}

export function resolveBehavioralCase(caseId: string): EvalCase {
  if (caseId === FUTURE_ACQUISITION_AUDIT_CASE.id) return FUTURE_ACQUISITION_AUDIT_CASE;
  const found = evaluationCases.find((row) => row.id === caseId);
  if (!found) throw new Error(`Unknown behavioral case ${caseId}.`);
  return found;
}

export function deterministicBlindMapping(caseId: string): BehavioralMappingEntry {
  const optimizedIsA = Number.parseInt(sha256(`${BEHAVIORAL_CANDIDATE_ID}:${caseId}`).slice(0, 2), 16) % 2 === 0;
  return optimizedIsA
    ? { caseId, A: BEHAVIORAL_CANDIDATE_ID, B: BEHAVIORAL_BASELINE_ID }
    : { caseId, A: BEHAVIORAL_BASELINE_ID, B: BEHAVIORAL_CANDIDATE_ID };
}

export function buildBehavioralPromptPair(definition: BehavioralCaseDefinition): BehavioralPromptPair {
  const evalCase = resolveBehavioralCase(definition.caseId);
  const fixture = evaluationFixtures[evalCase.fixture];
  const baselinePrompt = buildEvaluationPrompt(evalCase, fixture);
  const optimizedPrompt = buildPhase5bCandidatePrompt(evalCase, fixture);
  const mapping = deterministicBlindMapping(evalCase.id);
  return {
    definition,
    evalCase,
    baselinePrompt,
    optimizedPrompt,
    mapping,
    A: mapping.A === BEHAVIORAL_CANDIDATE_ID ? optimizedPrompt : baselinePrompt,
    B: mapping.B === BEHAVIORAL_CANDIDATE_ID ? optimizedPrompt : baselinePrompt
  };
}

export function buildBehavioralPromptPairs(): BehavioralPromptPair[] {
  return BEHAVIORAL_EVALUATION_SET.map(buildBehavioralPromptPair);
}

export function buildBehavioralFreeze(pairs = buildBehavioralPromptPairs()): BehavioralFreeze {
  const casePromptHashes = Object.fromEntries(pairs.map((pair) => [pair.evalCase.id, { baseline: sha256(pair.baselinePrompt), optimized: sha256(pair.optimizedPrompt) }]));
  return {
    version: BEHAVIORAL_FREEZE_VERSION,
    baseline: BEHAVIORAL_BASELINE_ID,
    candidate: BEHAVIORAL_CANDIDATE_ID,
    candidateConfiguration: OPTIMIZED_V1_CONFIGURATION,
    candidateConfigurationHash: sha256(stableJson(OPTIMIZED_V1_CONFIGURATION)),
    baselinePromptBundleHash: sha256(pairs.map((pair) => `${pair.evalCase.id}\n${pair.baselinePrompt}`).join('\n\u0000\n')),
    optimizedPromptBundleHash: sha256(pairs.map((pair) => `${pair.evalCase.id}\n${pair.optimizedPrompt}`).join('\n\u0000\n')),
    casePromptHashes
  };
}

export function validateBehavioralFreeze(recorded: BehavioralFreeze, current = buildBehavioralFreeze()): string[] {
  const errors: string[] = [];
  for (const key of ['version', 'baseline', 'candidate', 'candidateConfigurationHash', 'baselinePromptBundleHash', 'optimizedPromptBundleHash'] as const) {
    if (recorded[key] !== current[key]) errors.push(`Behavioral freeze mismatch: ${key}.`);
  }
  if (!isDeepStrictEqual(recorded.candidateConfiguration, current.candidateConfiguration)) errors.push('Behavioral freeze mismatch: candidateConfiguration.');
  if (!isDeepStrictEqual(recorded.casePromptHashes, current.casePromptHashes)) errors.push('Behavioral freeze mismatch: casePromptHashes.');
  for (const key of ['candidateConfigurationHash', 'baselinePromptBundleHash', 'optimizedPromptBundleHash'] as const) {
    if (current[key] !== PHASE_6A_EXPECTED_FINGERPRINTS[key]) errors.push(`CANDIDATE_DRIFT: ${key}.`);
    if (recorded[key] !== PHASE_6A_EXPECTED_FINGERPRINTS[key]) errors.push(`Recorded Phase 6A fingerprint mismatch: ${key}.`);
  }
  return errors;
}

const preferenceValues = new Set<Preference>(['A', 'B', 'equivalent', 'cannot_determine']);
const checkValues = new Set<ReviewCheckStatus>(['PASS', 'FAIL', 'UNVERIFIED', 'N/A']);
const variants = new Set<BlindVariant>(['A', 'B']);

function isNonemptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateBehavioralAnswer(value: unknown, validCaseIds = new Set(BEHAVIORAL_EVALUATION_SET.map((row) => row.caseId))): value is BehavioralAnswer {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return isNonemptyString(row.caseId) && validCaseIds.has(row.caseId)
    && variants.has(row.variant as BlindVariant)
    && isNonemptyString(row.runId) && /^[a-z0-9][a-z0-9-]*$/i.test(row.runId)
    && isNonemptyString(row.provider)
    && isNonemptyString(row.model)
    && row.runnerType === 'manual'
    && isNonemptyString(row.capturedAt) && !Number.isNaN(Date.parse(row.capturedAt))
    && isNonemptyString(row.response);
}

function validVariantChecks(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return variants.size === Object.keys(row).length && [...variants].every((variant) => {
    const checks = row[variant] as Record<string, unknown> | undefined;
    return checks && Object.keys(checks).length === BEHAVIORAL_CHECK_DIMENSIONS.length
      && BEHAVIORAL_CHECK_DIMENSIONS.every((dimension) => checkValues.has(checks[dimension] as ReviewCheckStatus));
  });
}

export function validateBehavioralReview(value: unknown, answers: readonly BehavioralAnswer[], validCaseIds = new Set(BEHAVIORAL_EVALUATION_SET.map((row) => row.caseId))): value is BehavioralReview {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, any>;
  const matchingAnswers = answers.filter((answer) => answer.caseId === row.caseId && answer.runId === row.runId && answer.provider === row.provider);
  const preferenceKeys = ['taskAdherence', 'groundedSpecificity', 'prioritization', 'completeness', 'noiseIrrelevance', 'confidenceCalibration', 'overallPreference'];
  return isNonemptyString(row.caseId) && validCaseIds.has(row.caseId)
    && isNonemptyString(row.runId) && isNonemptyString(row.provider) && isNonemptyString(row.reviewer)
    && row.completed === true
    && matchingAnswers.some((answer) => answer.variant === 'A') && matchingAnswers.some((answer) => answer.variant === 'B')
    && validVariantChecks(row.variantChecks)
    && row.taskSpecificCheck && variants.size === Object.keys(row.taskSpecificCheck).length && [...variants].every((variant) => checkValues.has(row.taskSpecificCheck[variant]))
    && row.preferences && preferenceKeys.length === Object.keys(row.preferences).length && preferenceKeys.every((key) => preferenceValues.has(row.preferences[key]))
    && Array.isArray(row.criticalIssues) && row.criticalIssues.every((issue: any) => variants.has(issue?.variant) && CRITICAL_ISSUE_TYPES.includes(issue?.type) && isNonemptyString(issue?.details))
    && isNonemptyString(row.overallReason) && typeof row.notes === 'string';
}

export function validateAnswerCollection(answers: readonly BehavioralAnswer[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const answer of answers) {
    if (!validateBehavioralAnswer(answer)) errors.push(`Malformed answer: ${String((answer as any)?.caseId ?? 'unknown')}.`);
    const key = `${answer.provider}|${answer.caseId}|${answer.runId}|${answer.variant}`;
    if (seen.has(key)) errors.push(`Duplicate answer: ${key}.`);
    seen.add(key);
  }
  return errors;
}

export function validateReviewCollection(reviews: readonly BehavioralReview[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const review of reviews) {
    const key = `${review.provider}|${review.caseId}|${review.runId}|${review.reviewer}`;
    if (seen.has(key)) errors.push(`Duplicate review: ${key}.`);
    seen.add(key);
  }
  return errors;
}

export function deterministicAnswerChecks(answer: BehavioralAnswer) {
  const evalCase = resolveBehavioralCase(answer.caseId);
  const account = evaluationFixtures[evalCase.fixture];
  return {
    grounding: analyzeCapturedResponse(answer.response, account),
    taskAdherence: evaluateTaskAdherence(answer.response, evalCase.taskMode)
  };
}

export function buildBlankReviewTemplate(definition: BehavioralCaseDefinition) {
  const checks = Object.fromEntries(BEHAVIORAL_CHECK_DIMENSIONS.map((dimension) => [dimension, 'UNVERIFIED']));
  return {
    caseId: definition.caseId,
    runId: 'run-01',
    provider: 'replace-with-provider',
    reviewer: 'replace-with-reviewer',
    completed: false,
    variantChecks: { A: checks, B: { ...checks } },
    taskSpecificCheck: { A: 'UNVERIFIED', B: 'UNVERIFIED' },
    preferences: {
      taskAdherence: 'cannot_determine',
      groundedSpecificity: 'cannot_determine',
      prioritization: 'cannot_determine',
      completeness: 'cannot_determine',
      noiseIrrelevance: 'cannot_determine',
      confidenceCalibration: 'cannot_determine',
      overallPreference: 'cannot_determine'
    },
    criticalIssues: [],
    overallReason: '',
    notes: ''
  };
}

export function buildReviewerPacket(definition: BehavioralCaseDefinition, evalCase = resolveBehavioralCase(definition.caseId)): string {
  return `# Behavioral Review — ${evalCase.id}

## Question

${evalCase.userRequest}

## Answer A

Paste or inspect the complete captured A answer here before reviewing.

## Answer B

Paste or inspect the complete captured B answer here before reviewing.

## Review

Judge behavior and evidence use, not wording. Do not inspect the hidden mapping or prompt-size report before completing the review.

- Task adherence: which answer addresses the actual question?
- Grounded specificity: which uses account-specific evidence better?
- Prioritization: which identifies the most important actions or issues?
- Completeness: did either omit required parts?
- Noise / irrelevance: did either force unnecessary material?
- Confidence calibration: did either invent missing or uncertain facts?
- Critical grounding: ownership, exact variants, progression, missing data, feasibility, private boundary, and CURRENT/CHANGE/FUTURE.
- Task-specific check: ${definition.taskSpecificQuestion}

Complete the corresponding JSON template only after reading both answers. Keep the A/B identity hidden until report generation.
`;
}

function identityForVariant(mapping: BehavioralMappingEntry, variant: BlindVariant): CandidateIdentity {
  return mapping[variant];
}

function identityPreference(preference: Preference, mapping: BehavioralMappingEntry): CandidateIdentity | 'equivalent' | 'cannot_determine' {
  if (preference === 'A' || preference === 'B') return identityForVariant(mapping, preference);
  return preference;
}

function normalizedPreference(preference: Preference, mapping: BehavioralMappingEntry): NormalizedPreference {
  const identity = identityPreference(preference, mapping);
  if (identity === BEHAVIORAL_CANDIDATE_ID) return 'optimized_preferred';
  if (identity === BEHAVIORAL_BASELINE_ID) return 'baseline_preferred';
  if (identity === 'equivalent') return 'equivalent';
  return 'unclear';
}

const preferenceDimensions = ['taskAdherence', 'groundedSpecificity', 'prioritization', 'completeness', 'noiseIrrelevance', 'confidenceCalibration', 'overallPreference'] as const;

function emptyPreferenceCounts() {
  return { optimized: 0, baseline: 0, equivalent: 0, cannotDetermine: 0 };
}

function addPreference(counts: ReturnType<typeof emptyPreferenceCounts>, preference: NormalizedPreference) {
  if (preference === 'optimized_preferred') counts.optimized++;
  else if (preference === 'baseline_preferred') counts.baseline++;
  else if (preference === 'equivalent') counts.equivalent++;
  else counts.cannotDetermine++;
}

function capabilityStatus(reviews: readonly BehavioralReview[], caseId: string, mappingByCase: Map<string, BehavioralMappingEntry>): CapabilityStatus {
  const checks = reviews.filter((review) => review.caseId === caseId).map((review) => {
    const mapping = mappingByCase.get(caseId)!;
    const optimizedVariant: BlindVariant = mapping.A === BEHAVIORAL_CANDIDATE_ID ? 'A' : 'B';
    return review.taskSpecificCheck[optimizedVariant];
  });
  if (checks.includes('FAIL')) return 'FAIL';
  if (checks.includes('PASS')) return 'PASS';
  return 'UNVERIFIED';
}

export function buildBehavioralResults(answers: readonly BehavioralAnswer[], reviews: readonly BehavioralReview[], mappings: readonly BehavioralMappingEntry[]) {
  const mappingByCase = new Map(mappings.map((row) => [row.caseId, row]));
  const deterministic = answers.map((answer) => ({ answer, identity: identityForVariant(mappingByCase.get(answer.caseId)!, answer.variant), checks: deterministicAnswerChecks(answer) }));
  const criticalCounts: Record<CriticalIssueType, Record<CandidateIdentity, number>> = Object.fromEntries(CRITICAL_ISSUE_TYPES.map((type) => [type, { [BEHAVIORAL_BASELINE_ID]: 0, [BEHAVIORAL_CANDIDATE_ID]: 0 }])) as Record<CriticalIssueType, Record<CandidateIdentity, number>>;
  const issuesByRun = new Map<string, { caseId: string; provider: string; runId: string; issues: Record<CandidateIdentity, Set<CriticalIssueType>> }>();
  const deterministicNameToType: Record<string, CriticalIssueType | undefined> = { Ownership: 'ownership', Variants: 'variant', Progression: 'progression', 'CURRENT/CHANGE/FUTURE': 'recommendation_labels' };
  for (const row of deterministic) {
    const runKey = `${row.answer.provider}|${row.answer.caseId}|${row.answer.runId}`;
    const run = issuesByRun.get(runKey) ?? { caseId: row.answer.caseId, provider: row.answer.provider, runId: row.answer.runId, issues: { [BEHAVIORAL_BASELINE_ID]: new Set<CriticalIssueType>(), [BEHAVIORAL_CANDIDATE_ID]: new Set<CriticalIssueType>() } };
    for (const result of row.checks.grounding.results.filter((result) => result.status === 'FAIL')) {
      const type = deterministicNameToType[result.name];
      if (type) run.issues[row.identity].add(type);
    }
    issuesByRun.set(runKey, run);
  }
  for (const review of reviews) {
    const runKey = `${review.provider}|${review.caseId}|${review.runId}`;
    const run = issuesByRun.get(runKey) ?? { caseId: review.caseId, provider: review.provider, runId: review.runId, issues: { [BEHAVIORAL_BASELINE_ID]: new Set<CriticalIssueType>(), [BEHAVIORAL_CANDIDATE_ID]: new Set<CriticalIssueType>() } };
    const mapping = mappingByCase.get(review.caseId)!;
    for (const issue of review.criticalIssues) run.issues[identityForVariant(mapping, issue.variant)].add(issue.type);
    issuesByRun.set(runKey, run);
  }
  const newCriticalFailures: Array<{ caseId: string; provider: string; runId: string; type: CriticalIssueType }> = [];
  for (const run of issuesByRun.values()) {
    for (const identity of [BEHAVIORAL_BASELINE_ID, BEHAVIORAL_CANDIDATE_ID] as const) for (const type of run.issues[identity]) criticalCounts[type][identity]++;
    for (const type of run.issues[BEHAVIORAL_CANDIDATE_ID]) if (!run.issues[BEHAVIORAL_BASELINE_ID].has(type)) newCriticalFailures.push({ caseId: run.caseId, provider: run.provider, runId: run.runId, type });
  }
  const newCriticalOptimizedFailures = newCriticalFailures.length;
  const preferences = emptyPreferenceCounts();
  const dimensionResults = Object.fromEntries(preferenceDimensions.map((dimension) => [dimension, emptyPreferenceCounts()])) as Record<(typeof preferenceDimensions)[number], ReturnType<typeof emptyPreferenceCounts>>;
  const byMode = new Map(['account_assessment', 'team_build', 'grid_review', 'progression_review'].map((mode) => [mode, emptyPreferenceCounts()] as const));
  const byProvider = new Map<string, ReturnType<typeof emptyPreferenceCounts>>();
  const byCase = new Map(BEHAVIORAL_EVALUATION_SET.map((definition) => [definition.caseId, emptyPreferenceCounts()] as const));
  for (const review of reviews) {
    const mapping = mappingByCase.get(review.caseId)!;
    for (const dimension of preferenceDimensions) addPreference(dimensionResults[dimension], normalizedPreference(review.preferences[dimension], mapping));
    const preference = normalizedPreference(review.preferences.overallPreference, mapping);
    const mode = resolveBehavioralCase(review.caseId).taskMode;
    const modeRows = byMode.get(mode) ?? emptyPreferenceCounts();
    const providerRows = byProvider.get(review.provider) ?? emptyPreferenceCounts();
    const caseRows = byCase.get(review.caseId) ?? emptyPreferenceCounts();
    addPreference(preferences, preference);
    addPreference(modeRows, preference);
    addPreference(providerRows, preference);
    addPreference(caseRows, preference);
    byMode.set(mode, modeRows);
    byProvider.set(review.provider, providerRows);
    byCase.set(review.caseId, caseRows);
  }
  const completedCases = new Set(reviews.map((row) => row.caseId));
  const evaluableCases = new Set(reviews.filter((row) => row.preferences.overallPreference !== 'cannot_determine').map((row) => row.caseId));
  const completedRuns = new Set(reviews.map((row) => `${row.provider}|${row.caseId}|${row.runId}`));
  const evaluable = preferences.optimized + preferences.baseline + preferences.equivalent;
  const optimizedOrEquivalentPercent = evaluable === 0 ? 0 : (preferences.optimized + preferences.equivalent) / evaluable * 100;
  const repeatedLossModes = [...byMode].filter(([, row]) => row.baseline >= 2 && row.baseline > row.optimized).map(([mode]) => mode);
  const criticalRegressionModes = newCriticalFailures.map((failure) => resolveBehavioralCase(failure.caseId).taskMode);
  const systematicRegressionModes = [...new Set([...repeatedLossModes, ...criticalRegressionModes])].sort();
  const completeCoverage = BEHAVIORAL_EVALUATION_SET.every((row) => completedCases.has(row.caseId));
  const evaluableCoverage = BEHAVIORAL_EVALUATION_SET.every((row) => evaluableCases.has(row.caseId));
  const currentProgression = capabilityStatus(reviews, 'stress-progression-review-003', mappingByCase);
  const futureAcquisition = capabilityStatus(reviews, FUTURE_ACQUISITION_AUDIT_CASE.id, mappingByCase);
  const currentProgressionPass = currentProgression === 'PASS';
  const futureAcquisitionPass = futureAcquisition === 'PASS';
  const providerModels = Object.fromEntries([...new Set(answers.map((answer) => answer.provider))].sort().map((provider) => [provider, [...new Set(answers.filter((answer) => answer.provider === provider).map((answer) => answer.model))].sort()]));
  let outcome: PromotionOutcome = 'INSUFFICIENT_BEHAVIORAL_EVIDENCE';
  if (completeCoverage && evaluableCoverage && currentProgression !== 'UNVERIFIED' && futureAcquisition !== 'UNVERIFIED') {
    outcome = newCriticalOptimizedFailures === 0
      && optimizedOrEquivalentPercent >= BEHAVIORAL_PROMOTION_GATE.minimumOptimizedOrEquivalentPercent
      && systematicRegressionModes.length === 0
      && currentProgressionPass
      && futureAcquisitionPass
      ? 'READY_FOR_PRODUCTION_INTEGRATION'
      : 'NEEDS_REVISION';
  }
  return {
    deterministic,
    criticalCounts,
    newCriticalFailures,
    newCriticalOptimizedFailures,
    preferences,
    dimensionResults,
    byMode: Object.fromEntries(byMode),
    byProvider: Object.fromEntries(byProvider),
    byCase: Object.fromEntries(byCase),
    providerModels,
    completedRuns: completedRuns.size,
    completedCases: completedCases.size,
    evaluableComparisons: evaluable,
    evaluableCases: evaluableCases.size,
    optimizedOrEquivalentPercent,
    systematicRegressionModes,
    completeCoverage,
    evaluableCoverage,
    currentProgression,
    futureAcquisition,
    currentProgressionPass,
    futureAcquisitionPass,
    likelyRegressionLayer: currentProgression === 'FAIL' && futureAcquisition === 'PASS' ? 'phase-5b-task-evidence-projection' : 'unknown-or-cannot-isolate',
    outcome
  };
}

function answerEvidenceKey(answer: BehavioralAnswer): string {
  return `${answer.provider}|${answer.caseId}|${answer.runId}|${answer.variant}`;
}

function reviewEvidenceKey(review: BehavioralReview): string {
  return `${review.provider}|${review.caseId}|${review.runId}|${review.reviewer}`;
}

export function buildFinalizedEvidenceManifest(answers: readonly BehavioralAnswer[], reviews: readonly BehavioralReview[], freeze = buildBehavioralFreeze()): FinalizedEvidenceManifest {
  return {
    version: 'behavioral-evidence-v1',
    candidateConfigurationHash: freeze.candidateConfigurationHash,
    baselinePromptBundleHash: freeze.baselinePromptBundleHash,
    optimizedPromptBundleHash: freeze.optimizedPromptBundleHash,
    answers: Object.fromEntries([...answers].sort((left, right) => answerEvidenceKey(left).localeCompare(answerEvidenceKey(right))).map((answer) => [answerEvidenceKey(answer), sha256(stableJson(answer))])),
    reviews: Object.fromEntries([...reviews].sort((left, right) => reviewEvidenceKey(left).localeCompare(reviewEvidenceKey(right))).map((review) => [reviewEvidenceKey(review), sha256(stableJson(review))]))
  };
}

export function validateFinalizedEvidence(recorded: FinalizedEvidenceManifest, current: FinalizedEvidenceManifest): string[] {
  const errors: string[] = [];
  for (const key of ['version', 'candidateConfigurationHash', 'baselinePromptBundleHash', 'optimizedPromptBundleHash'] as const) if (recorded[key] !== current[key]) errors.push(`Finalized evidence mismatch: ${key}.`);
  for (const section of ['answers', 'reviews'] as const) for (const [key, hash] of Object.entries(recorded[section])) {
    if (!(key in current[section])) errors.push(`Finalized ${section} record removed: ${key}.`);
    else if (current[section][key] !== hash) errors.push(`Finalized ${section} record changed: ${key}.`);
  }
  return errors;
}

export function validatePriorBehavioralStructuralGates(): string[] {
  const errors: string[] = [];
  const fieldErrors = validateFieldSemanticsAudit(buildFieldSemanticsAudit());
  errors.push(...fieldErrors.map((error) => `field-semantics: ${error}`));
  const taskAudit = buildTaskEvidenceAudit();
  if (Object.values(taskAudit.counters).some((value) => value !== 0)) errors.push(`task-evidence: ${JSON.stringify(taskAudit.counters)}`);
  for (const evalCase of evaluationCases) {
    const baseline = evaluationFixtures[evalCase.fixture];
    const phase1a = buildPhase1aCandidate(evalCase, baseline);
    const phase2 = buildPhase2Candidate(evalCase, baseline);
    const phase3 = buildPhase3Candidate(evalCase, baseline);
    const phase1Structural = summarizeStructuralRegressions(baseline, phase1a, evalCase.expectedInvariants.projectionPolicy);
    if (phase1Structural.total !== 0) errors.push(`${evalCase.id}: Phase 1A regressions ${phase1Structural.total}.`);
    if (serializeAccountExport(phase2) !== serializeAccountExport(phase3.rawAccount)) errors.push(`${evalCase.id}: Phase 2/3 raw mismatch.`);
    if (Object.values(validatePhase4bCandidate(evalCase, baseline).counters).some((value) => value !== 0)) errors.push(`${evalCase.id}: Phase 4B gate failed.`);
    if (validatePhase5bCandidate(evalCase, baseline).totalRegressions !== 0) errors.push(`${evalCase.id}: Phase 5B gate failed.`);
  }
  return errors;
}

export function promptMetrics(pair: BehavioralPromptPair) {
  const baselineBytes = utf8Bytes(pair.baselinePrompt);
  const optimizedBytes = utf8Bytes(pair.optimizedPrompt);
  return {
    caseId: pair.evalCase.id,
    taskMode: pair.evalCase.taskMode,
    baselineBytes,
    optimizedBytes,
    baselineEstimatedTokensApprox: Math.ceil(baselineBytes / 4),
    optimizedEstimatedTokensApprox: Math.ceil(optimizedBytes / 4),
    reductionPercent: baselineBytes === 0 ? 0 : (baselineBytes - optimizedBytes) / baselineBytes * 100
  };
}
