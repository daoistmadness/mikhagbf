import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CANONICAL_CONSTRAINTS, DATA_BOUNDARY_NOTE, EVIDENCE_DISCIPLINE, EXISTING_BUILD_GUIDANCE, STRUCTURED_RESPONSE_CONTRACT } from '../app/lib/prompt-builder';
import { evaluationCases } from './ai-evals/cases/cases';
import { evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';
import { productionScaleAccountFixture } from './ai-evals/fixtures/production-scale-account';
import { buildEvaluationPrompt, summarizeStructuralRegressions } from './ai-evals/harness';
import { buildPhase1aCandidate, buildPhase1aCandidatePrompt } from './ai-evals/projections/phase-1a';
import { buildPhase2Candidate, buildPhase2CandidatePrompt, PHASE_2_CANDIDATE_METADATA, validateGeneratedTaskContract } from './ai-evals/projections/phase-2';
import { evaluateTaskAdherence } from './ai-evals/task-adherence';
import { AI_TASK_MODES, AI_TASKS, getAiTaskDefinition, resolveTaskProjectionPolicy } from './ai-evals/task-modes';
import type { AiTaskMode, EvalCase } from './ai-evals/types';

const caseById = (id: string) => evaluationCases.find((item) => item.id === id)! as EvalCase;
const promptFor = (id: string) => {
  const evalCase = caseById(id);
  return buildPhase2CandidatePrompt(evalCase, evaluationFixtures[evalCase.fixture]);
};

describe('Phase 2 task-mode definitions', () => {
  test('supports exactly four deterministic modes and rejects unsupported modes', () => {
    expect(AI_TASK_MODES).toEqual(['account_assessment', 'team_build', 'grid_review', 'progression_review']);
    for (const mode of AI_TASK_MODES) expect(getAiTaskDefinition(mode).mode).toBe(mode);
    expect(() => getAiTaskDefinition('classify-this-with-an-llm')).toThrow('Unsupported AI task mode');
  });

  test('maps every case to exactly one explicit supported task mode', () => {
    expect(evaluationCases).toHaveLength(18);
    for (const evalCase of evaluationCases) expect(AI_TASK_MODES.includes(evalCase.taskMode)).toBe(true);
    expect(evaluationCases.filter((item) => item.taskMode === 'account_assessment')).toHaveLength(6);
    expect(evaluationCases.filter((item) => item.taskMode === 'team_build')).toHaveLength(5);
    expect(evaluationCases.filter((item) => item.taskMode === 'grid_review')).toHaveLength(3);
    expect(evaluationCases.filter((item) => item.taskMode === 'progression_review')).toHaveLength(4);
  });

  test('keeps stable contract versions and independent projection metadata', () => {
    expect(Object.fromEntries(AI_TASK_MODES.map((mode) => [mode, AI_TASKS[mode].responseContract.id]))).toEqual(PHASE_2_CANDIDATE_METADATA.contractVersions);
    expect(AI_TASKS.account_assessment.projectionPolicy).not.toBe(AI_TASKS.account_assessment.responseContract);
    expect(PHASE_2_CANDIDATE_METADATA).toMatchObject({ characterProjection: 'phase-1a', fieldPruning: false, dynamicClassifier: false, productionDefault: false });
  });

  test('uses explicit case projection overrides with deterministic mode defaults as fallback', () => {
    const accountEdge = caseById('edge-zero-null-001');
    expect(resolveTaskProjectionPolicy(accountEdge).character).toEqual({ owned: 'required', unowned: 'required' });
    const withoutOverride = { ...accountEdge, expectedInvariants: { ...accountEdge.expectedInvariants, projectionPolicy: undefined } };
    expect(resolveTaskProjectionPolicy(withoutOverride).character).toEqual({ owned: 'required', unowned: 'optional' });
  });
});

describe('Phase 2 generated prompt contracts', () => {
  test('account assessment requires assessment evidence and does not force team-build output', () => {
    const prompt = promptFor('account-assessment-001');
    for (const marker of ['Overall Assessment', 'Major Strengths', 'Major Weaknesses', 'Element Coverage', 'Highest-Impact Priorities', 'Uncertainties']) expect(prompt).toContain(marker);
    for (const marker of ['## 2. MC / Mainhand Setup', '### Frontline', '### Backline', '## 4. Weapon Grid', '## 5. Summon Setup', '## 6. Tactical Execution & Failure Points']) expect(prompt).not.toContain(marker);
    expect(validateGeneratedTaskContract(prompt, caseById('account-assessment-001'))).toEqual({ modeMatches: true, missingRequiredSections: [], presentForbiddenMarkers: [] });
  });

  test('team build retains MC, exact team, grid, summons, stability, labels, and priorities', () => {
    const prompt = promptFor('fire-team-001');
    for (const marker of ['MC / Mainhand Setup', 'Team Composition', 'Weapon Grid', 'Summon Setup', 'Tactical Execution & Failure Points', 'Immediate Upgrade Priorities', 'exact variant', 'CURRENT, CHANGE, or FUTURE']) expect(prompt).toContain(marker);
  });

  test('grid review prioritizes current canonical slots and minimal changes without a team rebuild', () => {
    const prompt = promptFor('fire-grid-review-001');
    for (const marker of ['Grid Verdict', 'Current Grid Review', 'canonical slot index', 'Highest-Impact Changes', 'prefer minimal']) expect(prompt).toContain(marker);
    expect(prompt).not.toContain('## 3. Team Composition');
  });

  test('progression review prioritizes bottlenecks, ranked dependencies, FUTURE opportunities, and uncertainty without combat execution', () => {
    const prompt = promptFor('progression-next-001');
    for (const marker of ['Progression Summary', 'Highest-Priority Improvements', 'Main bottleneck', 'Future Acquisition Opportunities', 'dependency-aware', 'Uncertainties']) expect(prompt).toContain(marker);
    expect(prompt).not.toContain('## 6. Tactical Execution & Failure Points');
  });

  test('preserves every centralized grounding and data-boundary instruction', () => {
    const prompt = promptFor('account-assessment-001');
    for (const shared of [CANONICAL_CONSTRAINTS, EVIDENCE_DISCIPLINE, EXISTING_BUILD_GUIDANCE, DATA_BOUNDARY_NOTE]) expect(prompt).toContain(shared);
  });

  test('validates every generated contract with no forced-section mismatch', () => {
    for (const evalCase of evaluationCases as readonly EvalCase[]) {
      const prompt = buildPhase2CandidatePrompt(evalCase, evaluationFixtures[evalCase.fixture]);
      expect(validateGeneratedTaskContract(prompt, evalCase), evalCase.id).toEqual({ modeMatches: true, missingRequiredSections: [], presentForbiddenMarkers: [] });
    }
  });
});

describe('Phase 2 composition and integrity', () => {
  test('uses exactly the Phase 1A account projection while changing only the response contract', () => {
    const evalCase = caseById('stress-account-assessment-001');
    expect(buildPhase2Candidate(evalCase, productionScaleAccountFixture)).toEqual(buildPhase1aCandidate(evalCase, productionScaleAccountFixture));
    const phase1 = buildPhase1aCandidatePrompt(evalCase, productionScaleAccountFixture);
    const phase2 = buildPhase2CandidatePrompt(evalCase, productionScaleAccountFixture);
    expect(phase1).toContain(STRUCTURED_RESPONSE_CONTRACT);
    expect(phase2).toBe(phase1.replace(STRUCTURED_RESPONSE_CONTRACT, AI_TASKS.account_assessment.responseContract.promptText));
  });

  test('leaves the full production baseline and Phase 1A generation unchanged', () => {
    const evalCase = caseById('stress-account-assessment-001');
    const baselineBefore = buildEvaluationPrompt(evalCase, productionScaleAccountFixture);
    const phase1Before = buildPhase1aCandidatePrompt(evalCase, productionScaleAccountFixture);
    buildPhase2CandidatePrompt(evalCase, productionScaleAccountFixture);
    expect(buildEvaluationPrompt(evalCase, productionScaleAccountFixture)).toBe(baselineBefore);
    expect(buildPhase1aCandidatePrompt(evalCase, productionScaleAccountFixture)).toBe(phase1Before);
    expect(phase1Before.length).toBeGreaterThan(0);
  });

  test('is deterministic and carries no classifier or external-call behavior', () => {
    for (const evalCase of evaluationCases as readonly EvalCase[]) {
      const baseline = evaluationFixtures[evalCase.fixture];
      expect(buildPhase2CandidatePrompt(evalCase, baseline)).toBe(buildPhase2CandidatePrompt(evalCase, baseline));
    }
    expect(getAiTaskDefinition.toString()).not.toMatch(/fetch|classif|model/i);
  });

  test('keeps all structural regression counters zero for standard and stress cases', () => {
    for (const evalCase of evaluationCases as readonly EvalCase[]) {
      const baseline = evaluationFixtures[evalCase.fixture];
      const candidate = buildPhase2Candidate(evalCase, baseline);
      expect(summarizeStructuralRegressions(baseline, candidate, evalCase.expectedInvariants.projectionPolicy).total, evalCase.id).toBe(0);
    }
  });
});

describe('structured synthetic task adherence', () => {
  const fixtures: Array<[string, AiTaskMode, 'PASS' | 'FAIL']> = [
    ['correct-account-assessment.md', 'account_assessment', 'PASS'],
    ['incorrect-account-assessment.md', 'account_assessment', 'FAIL'],
    ['correct-team-build.md', 'team_build', 'PASS'],
    ['incorrect-grid-review.md', 'grid_review', 'FAIL'],
    ['correct-progression-review.md', 'progression_review', 'PASS']
  ];

  test('accepts correct and rejects intentionally mismatched structured responses', () => {
    for (const [filename, mode, expected] of fixtures) {
      const response = readFileSync(join(import.meta.dir, 'ai-evals/synthetic-contract-responses', filename), 'utf8');
      expect(evaluateTaskAdherence(response, mode).status, filename).toBe(expected);
    }
  });

  test('leaves arbitrary free-form captured responses unverified', () => {
    expect(evaluateTaskAdherence('A useful but unannotated answer.', 'account_assessment').status).toBe('UNVERIFIED');
  });

  test('reports partially annotated section coverage as partial rather than guessing', () => {
    const response = '```ai-task-eval\n{"taskMode":"account_assessment","sections":["Overall Assessment"],"requirements":[]}\n```';
    expect(evaluateTaskAdherence(response, 'account_assessment').status).toBe('PARTIAL');
  });
});
