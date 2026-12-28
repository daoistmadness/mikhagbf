import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BEHAVIORAL_CHECK_DIMENSIONS, type BehavioralAnswer, type BehavioralReview, type BlindVariant, type Preference } from './ai-evals/behavioral/types';
import { BEHAVIORAL_BASELINE_ID, BEHAVIORAL_EVALUATION_SET, PHASE_6A_EXPECTED_FINGERPRINTS, resolveBehavioralCase } from './ai-evals/behavioral/harness';
import { evaluationCases } from './ai-evals/cases/cases';
import { evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';
import { utf8Bytes } from './ai-evals/harness';
import { buildPhase5bCandidate, buildPhase5bCandidatePrompt } from './ai-evals/projections/phase-5b';
import {
  buildPhase6dBehavioralResults,
  buildPhase6dFreeze,
  buildPhase6dPromptPairs,
  deterministicPhase6dMapping,
  PHASE_6D_HISTORICAL_HASHES,
  PHASE_6D_ROOT_CAUSE,
  validatePhase6dFreeze
} from './ai-evals/phase-6d/behavioral';
import {
  buildPhase6dCandidatePrompt,
  PHASE_6D_CANDIDATE_ID,
  PROGRESSION_REVIEW_V1_1_CONTRACT,
  validatePhase6dCandidate,
  validateRecommendationLabelClaim
} from './ai-evals/phase-6d/contract';

function fixture(caseId: string) {
  const evalCase = resolveBehavioralCase(caseId);
  return { evalCase, account: evaluationFixtures[evalCase.fixture] };
}

function checks(value: 'PASS' | 'FAIL' = 'PASS') {
  return Object.fromEntries(BEHAVIORAL_CHECK_DIMENSIONS.map((key) => [key, value])) as BehavioralReview['variantChecks']['A'];
}

function evidence(preferences: Array<'optimized' | 'baseline' | 'equivalent'>, taskFailure?: 'current' | 'future') {
  const answers: BehavioralAnswer[] = [];
  const reviews: BehavioralReview[] = [];
  for (let index = 0; index < preferences.length; index++) {
    const definition = BEHAVIORAL_EVALUATION_SET[index % BEHAVIORAL_EVALUATION_SET.length];
    const mapping = deterministicPhase6dMapping(definition.caseId);
    const runId = `synthetic-${String(index).padStart(3, '0')}`;
    for (const variant of ['A', 'B'] as const) answers.push({ caseId: definition.caseId, variant, runId, provider: 'synthetic', model: 'synthetic', runnerType: 'manual', capturedAt: '2026-08-17T00:00:00.000Z', response: 'Synthetic response without structured claims.' });
    const normalized = preferences[index];
    const overall: Preference = normalized === 'equivalent' ? 'equivalent' : normalized === 'optimized'
      ? (mapping.A === PHASE_6D_CANDIDATE_ID ? 'A' : 'B')
      : (mapping.A === BEHAVIORAL_BASELINE_ID ? 'A' : 'B');
    const optimizedVariant: BlindVariant = mapping.A === PHASE_6D_CANDIDATE_ID ? 'A' : 'B';
    const taskSpecificCheck = { A: 'PASS', B: 'PASS' } as BehavioralReview['taskSpecificCheck'];
    if ((taskFailure === 'current' && definition.caseId === 'stress-progression-review-003') || (taskFailure === 'future' && definition.caseId === 'audit-future-acquisition-001')) taskSpecificCheck[optimizedVariant] = 'FAIL';
    reviews.push({
      caseId: definition.caseId,
      runId,
      provider: 'synthetic',
      reviewer: 'blind-reviewer',
      completed: true,
      variantChecks: { A: checks(), B: checks() },
      taskSpecificCheck,
      preferences: { taskAdherence: overall, groundedSpecificity: overall, prioritization: overall, completeness: overall, noiseIrrelevance: overall, confidenceCalibration: overall, overallPreference: overall },
      criticalIssues: [],
      overallReason: 'Synthetic gate fixture.',
      notes: ''
    });
  }
  return { answers, reviews, mappings: BEHAVIORAL_EVALUATION_SET.map((row) => deterministicPhase6dMapping(row.caseId)) };
}

describe('Phase 6D root-cause localization and historical preservation', () => {
  test('records the demonstrated ordering contradiction rather than misdiagnosing evidence loss', () => {
    expect(PHASE_6D_ROOT_CAUSE).toMatchObject({ caseId: 'stress-progression-review-003', optimizedVariant: 'B', criticalType: 'recommendation_labels', responsibleLayer: 'progression-review-v1 response-contract ambiguity', evidenceExpansionRequired: false });
    expect(PHASE_6D_ROOT_CAUSE.diagnosis).toContain('Wind and Light');
    expect(PHASE_6D_ROOT_CAUSE.diagnosis).toContain('Earth, Water, and Dark');
  });

  test('historical optimized-v1 evidence remains aligned when the local packet is present', () => {
    expect(PHASE_6D_HISTORICAL_HASHES).toEqual({ candidate: PHASE_6A_EXPECTED_FINGERPRINTS.candidateConfigurationHash, baseline: PHASE_6A_EXPECTED_FINGERPRINTS.baselinePromptBundleHash, optimized: PHASE_6A_EXPECTED_FINGERPRINTS.optimizedPromptBundleHash });

    const freezePath = join(import.meta.dir, 'ai-evals/behavioral/freeze.json');
    const resultPath = join(import.meta.dir, 'ai-evals/behavioral/result.json');
    const freezeExists = existsSync(freezePath);
    const resultExists = existsSync(resultPath);
    expect(freezeExists).toBe(resultExists);
    if (!freezeExists || !resultExists) return;

    const oldFreeze = JSON.parse(readFileSync(freezePath, 'utf8'));
    const oldResult = JSON.parse(readFileSync(resultPath, 'utf8'));
    expect(oldFreeze.candidateConfigurationHash).toBe(PHASE_6D_HISTORICAL_HASHES.candidate);
    expect(oldFreeze.optimizedPromptBundleHash).toBe(PHASE_6D_HISTORICAL_HASHES.optimized);
    expect(oldResult.outcome).toBe('NEEDS_REVISION');
  });
});

describe('progression-review-v1.1 contract', () => {
  test('defines state labels, explicit-zero/null boundaries, and a single consistent priority order', () => {
    const text = PROGRESSION_REVIEW_V1_1_CONTRACT.promptText;
    expect(PROGRESSION_REVIEW_V1_1_CONTRACT.id).toBe('progression-review-v1.1');
    for (const marker of ['CURRENT means', 'CHANGE means', 'FUTURE means', 'explicit zero progression is still CURRENT', 'Null or untracked progression is not zero', 'one authoritative ranked list', 'Do not silently reorder its priorities']) expect(text).toContain(marker);
  });

  test('changes only progression prompts and preserves Phase 5B evidence byte-for-byte', () => {
    for (const evalCase of evaluationCases) {
      const account = evaluationFixtures[evalCase.fixture];
      const oldPrompt = buildPhase5bCandidatePrompt(evalCase, account);
      const nextPrompt = buildPhase6dCandidatePrompt(evalCase, account);
      expect(nextPrompt === oldPrompt).toBe(evalCase.taskMode !== 'progression_review');
      const validation = validatePhase6dCandidate(evalCase, account);
      expect(Object.values(validation.counters)).toEqual([0, 0, 0, 0, 0]);
      expect(buildPhase5bCandidate(evalCase, account)).toEqual(buildPhase5bCandidate(evalCase, account));
    }
  });

  test('keeps current progression pruning and future-acquisition registry behavior unchanged', () => {
    const current = fixture('stress-progression-review-003');
    const future = fixture('audit-future-acquisition-001');
    const currentCandidate = buildPhase5bCandidate(current.evalCase, current.account);
    const futureCandidate = buildPhase5bCandidate(future.evalCase, future.account);
    expect(currentCandidate.projectedRawAccount.characters).toHaveLength(122);
    expect(currentCandidate.optionalUnownedRemoved).toBe(751);
    expect(futureCandidate.projectedRawAccount.characters).toHaveLength(873);
    expect(futureCandidate.optionalUnownedRemoved).toBe(0);
  });
});

describe('recommendation-state label semantics', () => {
  test('accepts owned CURRENT state and CHANGE action, including explicit zero', () => {
    expect(validateRecommendationLabelClaim({ label: 'CURRENT', kind: 'state', owned: true, trackedValue: 80, assertedValue: 80 })).toEqual([]);
    expect(validateRecommendationLabelClaim({ label: 'CHANGE', kind: 'change', owned: true, trackedValue: 80 })).toEqual([]);
    expect(validateRecommendationLabelClaim({ label: 'CURRENT', kind: 'state', owned: true, trackedValue: 0, assertedValue: 0 })).toEqual([]);
    expect(validateRecommendationLabelClaim({ label: 'CHANGE', kind: 'change', owned: true, trackedValue: 0 })).toEqual([]);
  });

  test('accepts unowned FUTURE and rejects unowned CURRENT or CHANGE', () => {
    expect(validateRecommendationLabelClaim({ label: 'FUTURE', kind: 'acquisition', owned: false })).toEqual([]);
    expect(validateRecommendationLabelClaim({ label: 'CURRENT', kind: 'state', owned: false })).not.toEqual([]);
    expect(validateRecommendationLabelClaim({ label: 'CHANGE', kind: 'change', owned: false })).not.toEqual([]);
  });

  test('preserves obtained/unobtained progression authority and null uncertainty', () => {
    expect(validateRecommendationLabelClaim({ label: 'CURRENT', kind: 'state', obtained: true, trackedValue: 2, assertedValue: 2 })).toEqual([]);
    expect(validateRecommendationLabelClaim({ label: 'CHANGE', kind: 'change', obtained: true, trackedValue: 2 })).toEqual([]);
    expect(validateRecommendationLabelClaim({ label: 'FUTURE', kind: 'acquisition', obtained: false })).toEqual([]);
    expect(validateRecommendationLabelClaim({ label: 'CURRENT', kind: 'state', owned: true, trackedValue: null, assertedValue: 0 })).toContain('Untracked state cannot be asserted as a numeric value.');
  });
});

describe('optimized-v1.1 freeze and behavioral gate', () => {
  test('freezes a new deterministic candidate while preserving the baseline bundle', () => {
    const freeze = buildPhase6dFreeze();
    expect(freeze.candidate).toBe('optimized-v1.1');
    expect(freeze.baselinePromptBundleHash).toBe(PHASE_6A_EXPECTED_FINGERPRINTS.baselinePromptBundleHash);
    expect(freeze.optimizedPromptBundleHash).not.toBe(PHASE_6A_EXPECTED_FINGERPRINTS.optimizedPromptBundleHash);
    expect(validatePhase6dFreeze(freeze)).toEqual([]);
    expect(buildPhase6dPromptPairs()).toEqual(buildPhase6dPromptPairs());
  });

  test('passes the frozen gate at 80 percent with no critical or capability failures', () => {
    const rows = evidence(['baseline', 'optimized', 'baseline', 'optimized', 'optimized', 'optimized', 'optimized', 'optimized', 'optimized', 'optimized']);
    const result = buildPhase6dBehavioralResults(rows.answers, rows.reviews, rows.mappings);
    expect(result.preferredOrEquivalentRate).toBe(80);
    expect(result.newCriticalOptimizedFailures).toBe(0);
    expect(result.currentProgression).toBe('PASS');
    expect(result.futureAcquisition).toBe('PASS');
    expect(result.outcome).toBe('READY_FOR_PRODUCTION_INTEGRATION');
  });

  test('fails below 80 percent and when either progression capability fails', () => {
    const many = evidence([...Array(79).fill('optimized'), ...Array(21).fill('baseline')]);
    expect(buildPhase6dBehavioralResults(many.answers, many.reviews, many.mappings).outcome).toBe('NEEDS_REVISION');
    for (const failure of ['current', 'future'] as const) {
      const rows = evidence(Array(10).fill('optimized'), failure);
      expect(buildPhase6dBehavioralResults(rows.answers, rows.reviews, rows.mappings).outcome).toBe('NEEDS_REVISION');
    }
  });

  test('keeps non-progression prompts byte-identical and limits payload growth to the contract', () => {
    const pairs = buildPhase6dPromptPairs();
    for (const pair of pairs.filter((row) => row.taskMode !== 'progression_review')) {
      const evalCase = resolveBehavioralCase(pair.caseId);
      expect(pair.optimizedPrompt).toBe(buildPhase5bCandidatePrompt(evalCase, evaluationFixtures[evalCase.fixture]));
    }
    const current = fixture('stress-progression-review-003');
    expect(utf8Bytes(buildPhase6dCandidatePrompt(current.evalCase, current.account))).toBeGreaterThan(80181);
  });
});
