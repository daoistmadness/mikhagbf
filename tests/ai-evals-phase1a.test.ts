import { describe, expect, test } from 'bun:test';
import { evaluationCases } from './ai-evals/cases/cases';
import { evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';
import { productionScaleAccountFixture } from './ai-evals/fixtures/production-scale-account';
import { buildEvaluationPrompt, compareAccountExports, serializeAccountExport, summarizeStructuralRegressions, validateAccountStructure } from './ai-evals/harness';
import { buildPhase1aCandidate, buildPhase1aCandidatePrompt, PHASE_1A_CANDIDATE_METADATA, projectPhase1aCharacters } from './ai-evals/projections/phase-1a';
import type { EvalCase } from './ai-evals/types';

const caseById = (id: string) => evaluationCases.find((item) => item.id === id)! as EvalCase;
const stressAssessment = caseById('stress-account-assessment-001');
const stressProgression = caseById('stress-progression-review-003');

describe('Phase 1A character-record projection', () => {
  test('removes only policy-optional unowned characters', () => {
    const candidate = buildPhase1aCandidate(stressAssessment, productionScaleAccountFixture);
    expect(candidate.characters).toHaveLength(122);
    expect(candidate.characters.every((row: any) => row.is_owned === true)).toBe(true);
  });

  test('preserves required owned and required unowned characters', () => {
    const optionalCandidate = buildPhase1aCandidate(stressAssessment, productionScaleAccountFixture);
    expect(optionalCandidate.characters.find((row: any) => row.id === 10002)).toEqual(productionScaleAccountFixture.characters.find((row: any) => row.id === 10002));
    const requiredCandidate = buildPhase1aCandidate(stressProgression, productionScaleAccountFixture);
    expect(requiredCandidate.characters.find((row: any) => row.id === 10001)).toEqual(productionScaleAccountFixture.characters.find((row: any) => row.id === 10001));
    expect(requiredCandidate.characters).toHaveLength(873);
  });

  test('promotes and preserves an otherwise-optional referenced character', () => {
    const baseline = structuredClone(productionScaleAccountFixture);
    baseline.teams.Fire[0].characters[0] = { slot_index: 0, position: 'frontline', character_id: 10001, character_name: 'Percival', element: 'Fire', is_essential: true, slot_role: 'Standard' };
    const candidate = projectPhase1aCharacters(baseline, stressAssessment.expectedInvariants.projectionPolicy);
    expect(candidate.characters.some((row: any) => row.id === 10001)).toBe(true);
    expect(validateAccountStructure(candidate).every((item) => item.status === 'PASS')).toBe(true);
  });

  test('preserves every surviving character deeply and in relative baseline order', () => {
    const candidate = buildPhase1aCandidate(stressAssessment, productionScaleAccountFixture);
    const baselineById = new Map(productionScaleAccountFixture.characters.map((row: any) => [row.id, row]));
    expect(candidate.characters.every((row: any) => row === baselineById.get(row.id))).toBe(true);
    const expectedOrder = productionScaleAccountFixture.characters.filter((row: any) => row.is_owned).map((row: any) => row.id);
    expect(candidate.characters.map((row: any) => row.id)).toEqual(expectedOrder);
  });

  test('preserves explicit zero and null/untracked progression according to policy', () => {
    const optionalCandidate = buildPhase1aCandidate(stressAssessment, productionScaleAccountFixture);
    expect(optionalCandidate.characters.find((row: any) => row.id === 10009)).toMatchObject({ level: 0, awakening_level: 0, awakening_type: '' });
    const requiredCandidate = buildPhase1aCandidate(stressProgression, productionScaleAccountFixture);
    expect(requiredCandidate.characters.find((row: any) => row.id === 10010)).toMatchObject({ awakening_type: null, notes: null });
    expect(requiredCandidate.profile.master_level).toBeNull();
  });

  test('preserves exact required variants without merging or renaming them', () => {
    const optionalCandidate = buildPhase1aCandidate(stressAssessment, productionScaleAccountFixture);
    expect(optionalCandidate.characters.filter((row: any) => row.name.startsWith('Percival')).map((row: any) => [row.id, row.name, row.version])).toEqual([[10002, 'Percival (Grand)', 'Grand']]);
    const requiredCandidate = buildPhase1aCandidate(stressProgression, productionScaleAccountFixture);
    expect(requiredCandidate.characters.filter((row: any) => row.name.startsWith('Percival')).map((row: any) => row.id)).toEqual([10001, 10002, 10003]);
  });

  test('leaves the baseline export and every non-character root unchanged', () => {
    const before = serializeAccountExport(productionScaleAccountFixture);
    const baselinePromptBefore = buildEvaluationPrompt(stressAssessment, productionScaleAccountFixture);
    const candidate = buildPhase1aCandidate(stressAssessment, productionScaleAccountFixture);
    expect(serializeAccountExport(productionScaleAccountFixture)).toBe(before);
    expect(buildEvaluationPrompt(stressAssessment, productionScaleAccountFixture)).toBe(baselinePromptBefore);
    for (const key of Object.keys(productionScaleAccountFixture).filter((key) => key !== 'characters')) expect(candidate[key]).toBe(productionScaleAccountFixture[key]);
    expect(PHASE_1A_CANDIDATE_METADATA).toMatchObject({ fieldPruning: false, taskSpecificFiltering: false, productionDefault: false });
  });

  test('uses identical prompt instructions and changes only serialized character inclusion', () => {
    const candidate = buildPhase1aCandidate(stressAssessment, productionScaleAccountFixture);
    expect(buildPhase1aCandidatePrompt(stressAssessment, productionScaleAccountFixture)).toBe(buildEvaluationPrompt(stressAssessment, candidate));
    expect(buildPhase1aCandidatePrompt(stressAssessment, productionScaleAccountFixture)).not.toBe(buildEvaluationPrompt(stressAssessment, productionScaleAccountFixture));
  });

  test('passes standard and production-scale structural comparisons', () => {
    for (const evalCase of [caseById('account-assessment-001'), stressAssessment]) {
      const baseline = evaluationFixtures[evalCase.fixture];
      const candidate = buildPhase1aCandidate(evalCase, baseline);
      expect(compareAccountExports(baseline, candidate, evalCase.expectedInvariants.projectionPolicy).every((item) => item.status === 'PASS')).toBe(true);
    }
  });

  test('produces no dangling references after character removal', () => {
    const candidate = buildPhase1aCandidate(stressAssessment, productionScaleAccountFixture);
    expect(validateAccountStructure(candidate).find((item) => item.name === 'Reference integrity')).toMatchObject({ status: 'PASS', details: [] });
  });

  test('keeps every structural regression counter at zero for all 18 cases', () => {
    for (const evalCase of evaluationCases as readonly EvalCase[]) {
      const baseline = evaluationFixtures[evalCase.fixture];
      const candidate = buildPhase1aCandidate(evalCase, baseline);
      const summary = summarizeStructuralRegressions(baseline, candidate, evalCase.expectedInvariants.projectionPolicy);
      expect(summary.total, evalCase.id).toBe(0);
    }
  });
});
