import { describe, expect, test } from 'bun:test';
import { assertFullPromptParity } from '../scripts/ai-prompt-candidates';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  AI_PROMPT_CANDIDATE_IDS,
  AI_PROMPT_CANDIDATE_REGISTRY,
  assertCandidateAllowed,
  DEFAULT_AI_PROMPT_CANDIDATE,
  generatePromptForCase,
  logPromptGenerationMetadata,
  resolveAiPromptCandidate,
  resolveRuntimeCandidate
} from '../app/lib/prompt-candidates';
import { buildPhase6dCandidatePrompt, PHASE_6D_CANDIDATE_ID } from './ai-evals/phase-6d/contract';
import { BEHAVIORAL_EVALUATION_SET, resolveBehavioralCase } from './ai-evals/behavioral/harness';
import { evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';
import { evaluationCases } from './ai-evals/cases/cases';
import { buildEvaluationPrompt } from './ai-evals/harness';
import { buildPhase6dPromptPairs } from './ai-evals/phase-6d/behavioral';

// ---------------------------------------------------------------------------
// Phase 7B — Evaluation-Only Candidate Policy
// ---------------------------------------------------------------------------

describe('Phase 7B Candidate Registry & Evaluation Metadata', () => {
  test('evaluation default is optimized-v1.1 without production promotion', () => {
    expect(DEFAULT_AI_PROMPT_CANDIDATE).toBe('optimized-v1.1');
    expect(resolveAiPromptCandidate()).toBe('optimized-v1.1');
    expect(resolveAiPromptCandidate(null)).toBe('optimized-v1.1');
    expect(resolveAiPromptCandidate(undefined)).toBe('optimized-v1.1');
  });

  test('optimized-v1.1 registry metadata reflects promotion accurately', () => {
    const optimized = AI_PROMPT_CANDIDATE_REGISTRY['optimized-v1.1'];
    // Evaluation-only candidate; production promotion is not approved.
    expect(optimized.eligibility).toBe('evaluation-only');
    expect(optimized.default).toBe(true);
    expect(optimized.runtimeSelectable).toBe(false);
    // Behavioral gate is NOT changed by evaluation waiver — must remain INSUFFICIENT
    expect(optimized.behavioralGate).toBe('INSUFFICIENT_BEHAVIORAL_EVIDENCE');
    // Evaluation authorization is separate from gate and is not production approval.
    expect(optimized.promotionAuthorization).toBe('OPERATOR_EVALUATION_WAIVER');
    // Rollback candidate must be identified
    expect(optimized.rollbackCandidate).toBe('baseline-full-v1');
    // Fingerprint and bundle hash remain unchanged
    expect(optimized.fingerprint).toBe('418bb5bc43c40774ca45d3e144b7266fdddf36bba6993d3441470c2fcb8d00be');
    expect(optimized.bundleHash).toBe('0537dde6f8403920b181cdb17b56bf170e4e2afd3f134a477e314890d882b2a6');
  });

  test('baseline-full-v1 registry metadata reflects rollback role', () => {
    const baseline = AI_PROMPT_CANDIDATE_REGISTRY['baseline-full-v1'];
    expect(baseline.eligibility).toBe('production');
    expect(baseline.default).toBe(false);
    expect(baseline.runtimeSelectable).toBe(true);
    expect(baseline.behavioralGate).toBe('READY_FOR_PRODUCTION_INTEGRATION');
    expect(baseline.promotionAuthorization).toBe('STANDARD_BEHAVIORAL_GATE');
    expect(baseline.bundleHash).toBe('eadc163906bb53e9e0e63cb41e26985c5ce9d168bae72144c9c93a5d818168fc');
  });

  test('behavioral gate status is INSUFFICIENT for optimized-v1.1 (Phase 6F.1 incomplete)', () => {
    // This is the critical invariant: evaluation authorization != gate passage.
    const optimized = AI_PROMPT_CANDIDATE_REGISTRY['optimized-v1.1'];
    expect(optimized.behavioralGate).not.toBe('READY_FOR_PRODUCTION_INTEGRATION');
    expect(optimized.behavioralGate).toBe('INSUFFICIENT_BEHAVIORAL_EVIDENCE');
    expect(optimized.promotionAuthorization).toBe('OPERATOR_EVALUATION_WAIVER');
  });
});

describe('Phase 7B Evaluation vs Production Candidate Resolution', () => {
  test('production resolver defaults to baseline-full-v1', () => {
    expect(resolveRuntimeCandidate()).toBe('baseline-full-v1');
    expect(resolveRuntimeCandidate(null)).toBe('baseline-full-v1');
    expect(resolveRuntimeCandidate(undefined)).toBe('baseline-full-v1');
    expect(resolveRuntimeCandidate('')).toBe('baseline-full-v1');
  });

  test('explicit AI_PROMPT_CANDIDATE=baseline-full-v1 override triggers rollback path', () => {
    expect(resolveRuntimeCandidate('baseline-full-v1')).toBe('baseline-full-v1');
  });

  test('production resolver rejects evaluation-only optimized-v1.1', () => {
    expect(resolveRuntimeCandidate('optimized-v1.1')).toBe('baseline-full-v1');
  });

  test('invalid AI_PROMPT_CANDIDATE value fails closed to baseline-full-v1', () => {
    // Must never silently select an unknown pipeline
    expect(resolveRuntimeCandidate('garbage')).toBe('baseline-full-v1');
    expect(resolveRuntimeCandidate('optimized-v999')).toBe('baseline-full-v1');
    expect(resolveRuntimeCandidate('BASELINE-FULL-V1')).toBe('baseline-full-v1');
  });
});

describe('Phase 7B resolveAiPromptCandidate (explicit override / test/CLI path)', () => {
  test('evaluation resolver can compare both candidates', () => {
    expect(resolveAiPromptCandidate('baseline-full-v1')).toBe('baseline-full-v1');
    expect(resolveAiPromptCandidate('optimized-v1.1')).toBe('optimized-v1.1');
  });

  test('unknown candidate string throws loudly', () => {
    expect(() => {
      resolveAiPromptCandidate('optimized-v999');
    }).toThrow(/Unknown AI prompt candidate/);
  });

  test('production guard allows baseline and rejects evaluation-only optimized', () => {
    expect(() => assertCandidateAllowed('baseline-full-v1')).not.toThrow();
    expect(() => assertCandidateAllowed('optimized-v1.1')).toThrow(/evaluation-only/);
    expect(() => assertCandidateAllowed('optimized-v1.1', { environment: 'test' })).not.toThrow();
  });
});

describe('Phase 7B Production Boundary', () => {
  test('production export route remains on the existing baseline builder', () => {
    const exportRoute = readFileSync(new URL('../app/routes/export.tsx', import.meta.url), 'utf8');
    expect(exportRoute).toContain('buildFullPrompt');
    expect(exportRoute).not.toContain('prompt-candidates');
    expect(exportRoute).not.toContain('generatePromptForCase');
  });
});

describe('Phase 7B Observability Metadata', () => {
  test('generatePromptForCase returns well-formed observability meta for optimized (default)', () => {
    const evalCase = evaluationCases[0]!;
    const account = evaluationFixtures[evalCase.fixture];
    const result = generatePromptForCase(evalCase, account);

    expect(result.candidateId).toBe('optimized-v1.1');
    expect(result.isDefault).toBe(true);
    expect(result.meta.candidateId).toBe('optimized-v1.1');
    expect(result.meta.candidateVersion).toBe('1.1.0');
    expect(result.meta.taskMode).toBe(evalCase.taskMode);
    expect(result.meta.promotionAuthorization).toBe('OPERATOR_EVALUATION_WAIVER');
    expect(result.meta.behavioralGate).toBe('INSUFFICIENT_BEHAVIORAL_EVIDENCE');
    expect(result.meta.promptBytes).toBeGreaterThan(0);
    expect(result.meta.promptSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.meta.isDefault).toBe(true);
  });

  test('generatePromptForCase returns correct meta for baseline rollback path', () => {
    const evalCase = evaluationCases[0]!;
    const account = evaluationFixtures[evalCase.fixture];
    const result = generatePromptForCase(evalCase, account, { candidate: 'baseline-full-v1' });

    expect(result.candidateId).toBe('baseline-full-v1');
    expect(result.isDefault).toBe(false);
    expect(result.meta.candidateId).toBe('baseline-full-v1');
    expect(result.meta.candidateVersion).toBe('1.0.0');
    expect(result.meta.promotionAuthorization).toBe('STANDARD_BEHAVIORAL_GATE');
    expect(result.meta.behavioralGate).toBe('READY_FOR_PRODUCTION_INTEGRATION');
    expect(result.meta.isDefault).toBe(false);
  });

  test('logPromptGenerationMetadata does not throw (no content in output)', () => {
    const evalCase = evaluationCases[0]!;
    const account = evaluationFixtures[evalCase.fixture];
    const result = generatePromptForCase(evalCase, account);
    expect(() => logPromptGenerationMetadata(result.meta)).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Phase 7A Frozen Parity Gate — re-verified after Phase 7B evaluation changes
// ---------------------------------------------------------------------------

describe('Phase 7B Frozen Parity Gate (10 Behavioral Cases)', () => {
  const promptPairs = buildPhase6dPromptPairs();

  test('evaluation default (optimized-v1.1) generates byte-identical prompts to frozen Phase 6D/6F (10/10)', () => {
    for (const bCase of BEHAVIORAL_EVALUATION_SET) {
      const evalCase = resolveBehavioralCase(bCase.caseId);
      const account = evaluationFixtures[evalCase.fixture];
      const pair = promptPairs.find((p) => p.caseId === bCase.caseId)!;

      // No candidate override — exercises the new default path
      const generated = generatePromptForCase(evalCase, account);

      expect(generated.candidateId).toBe('optimized-v1.1');
      expect(generated.isDefault).toBe(true);
      expect(generated.prompt).toBe(pair.optimizedPrompt);
    }
  });

  test('explicit baseline rollback generates byte-identical prompts (10/10)', () => {
    for (const bCase of BEHAVIORAL_EVALUATION_SET) {
      const evalCase = resolveBehavioralCase(bCase.caseId);
      const account = evaluationFixtures[evalCase.fixture];

      const generated = generatePromptForCase(evalCase, account, { candidate: 'baseline-full-v1' });
      const expected = buildEvaluationPrompt(evalCase, account);

      expect(generated.prompt).toBe(expected);
      expect(generated.candidateId).toBe('baseline-full-v1');
      expect(generated.isDefault).toBe(false);
    }
  });

  test('bundle hashes match frozen values exactly after Phase 7B evaluation changes', () => {
    const baselinePrompts = BEHAVIORAL_EVALUATION_SET.map((bCase) => {
      const evalCase = resolveBehavioralCase(bCase.caseId);
      const account = evaluationFixtures[evalCase.fixture];
      return `${bCase.caseId}\n${generatePromptForCase(evalCase, account, { candidate: 'baseline-full-v1' }).prompt}`;
    }).join('\n\0\n');

    const optimizedPrompts = BEHAVIORAL_EVALUATION_SET.map((bCase) => {
      const evalCase = resolveBehavioralCase(bCase.caseId);
      const account = evaluationFixtures[evalCase.fixture];
      return `${bCase.caseId}\n${generatePromptForCase(evalCase, account).prompt}`;
    }).join('\n\0\n');

    const baselineHash = createHash('sha256').update(baselinePrompts).digest('hex');
    const optimizedHash = createHash('sha256').update(optimizedPrompts).digest('hex');

    expect(baselineHash).toBe('eadc163906bb53e9e0e63cb41e26985c5ce9d168bae72144c9c93a5d818168fc');
    expect(optimizedHash).toBe('0537dde6f8403920b181cdb17b56bf170e4e2afd3f134a477e314890d882b2a6');
  });
});

describe('Phase 7B Full Evaluation-Suite Parity (18/18 Cases)', () => {
  test('parity gate rejects missing cases and either side drifting', () => {
    expect(() => assertFullPromptParity(18, 18, 18)).not.toThrow();
    expect(() => assertFullPromptParity(17, 18, 18)).toThrow(/18\/18/);
    expect(() => assertFullPromptParity(18, 17, 18)).toThrow(/18\/18/);
    expect(() => assertFullPromptParity(18, 18, 17)).toThrow(/18\/18/);
  });

  test('all 18 evaluation cases: default path generates optimized byte-identical prompts', () => {
    for (const evalCase of evaluationCases) {
      const account = evaluationFixtures[evalCase.fixture];

      // Default path — must now return optimized-v1.1
      const genDefault = generatePromptForCase(evalCase, account);
      const expectedOptimized = buildPhase6dCandidatePrompt(evalCase, account);
      expect(genDefault.candidateId).toBe('optimized-v1.1');
      expect(genDefault.prompt).toBe(expectedOptimized);

      // Explicit rollback path
      const genRollback = generatePromptForCase(evalCase, account, { candidate: 'baseline-full-v1' });
      const expectedBaseline = buildEvaluationPrompt(evalCase, account);
      expect(genRollback.candidateId).toBe('baseline-full-v1');
      expect(genRollback.prompt).toBe(expectedBaseline);
    }
  });

  test('all task modes exercised: account_assessment / team_build / grid_review / progression_review', () => {
    const modesFound = new Set<string>();
    for (const evalCase of evaluationCases) {
      modesFound.add(evalCase.taskMode);
    }
    expect(modesFound.has('account_assessment')).toBe(true);
    expect(modesFound.has('team_build')).toBe(true);
    expect(modesFound.has('grid_review')).toBe(true);
    expect(modesFound.has('progression_review')).toBe(true);
  });
});

describe('Phase 7B Phase 6F Artifact Immutability', () => {
  test('Phase 6D candidate ID is unchanged by Phase 7B evaluation changes', () => {
    expect(PHASE_6D_CANDIDATE_ID).toBe('optimized-v1.1');
  });

  test('optimized-v1.1 fingerprint remains frozen', () => {
    const descriptor = AI_PROMPT_CANDIDATE_REGISTRY['optimized-v1.1'];
    expect(descriptor.fingerprint).toBe('418bb5bc43c40774ca45d3e144b7266fdddf36bba6993d3441470c2fcb8d00be');
  });

  test('all candidate IDs remain stable', () => {
    expect(AI_PROMPT_CANDIDATE_IDS).toEqual(['baseline-full-v1', 'optimized-v1.1']);
  });
});
