import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildFullPrompt } from '../app/lib/prompt-builder';
import { evaluationCases } from './ai-evals/cases/cases';
import { balancedAccountFixture, evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';
import { createProductionScaleAccountFixture, createSyntheticCharacterRegistry, productionScaleAccountFixture } from './ai-evals/fixtures/production-scale-account';
import { analyzeCapturedResponse, buildComparisonMetrics, buildEvaluationPrompt, compareAccountExports, estimateTokensApprox, evaluateStructuredResponse, measureEvaluationCase, parseStructuredResponse, promptOptionsForCase, serializeAccountExport, utf8Bytes, validateAccountStructure, validateCapturedResponseRecord, validateEvaluationCases } from './ai-evals/harness';
import type { EvalCase, StructuredResponseAnnotation } from './ai-evals/types';

const fixture = () => structuredClone(balancedAccountFixture);
const invariant = (results: ReturnType<typeof compareAccountExports>, name: string) => results.find((item) => item.name === name)!;

describe('AI evaluation cases and production prompt generation', () => {
  test('validates 15 standard and 3 stress cases across all requested task categories', () => {
    expect(evaluationCases).toHaveLength(18);
    expect(evaluationCases.filter((item) => item.fixture !== 'production-scale-account')).toHaveLength(15);
    expect(evaluationCases.filter((item) => item.fixture === 'production-scale-account')).toHaveLength(3);
    expect(validateEvaluationCases()).toEqual([]);
    expect(new Set(evaluationCases.map((item) => item.taskType))).toEqual(new Set(['account_assessment', 'team_build', 'grid_review', 'progression_guidance', 'progression_review', 'edge_data_quality']));
    expect(evaluationCases.filter((item) => item.fixture !== 'production-scale-account' && item.taskType === 'team_build')).toHaveLength(4);
    expect(evaluationCases.some((item) => item.id.includes('improve'))).toBe(true);
  });

  test('uses the exact production prompt builder with the exact serialized fixture payload', () => {
    const evalCase = evaluationCases[0];
    const json = serializeAccountExport(evaluationFixtures[evalCase.fixture]);
    expect(buildEvaluationPrompt(evalCase)).toBe(buildFullPrompt(promptOptionsForCase(evalCase), json));
    expect(buildEvaluationPrompt(evalCase).endsWith(json)).toBe(true);
  });

  test('calculates UTF-8 payload bytes and clearly approximate token counts', () => {
    expect(utf8Bytes('é')).toBe(2);
    expect(estimateTokensApprox('12345')).toBe(2);
    const metrics = measureEvaluationCase(evaluationCases[0]);
    expect(metrics.accountDataBytes).toBe(utf8Bytes(serializeAccountExport(balancedAccountFixture)));
    expect(metrics.estimatedTokensApprox).toBe(Math.ceil(metrics.fullPromptBytes / 4));
    expect(metrics.exportSchemaVersion).toBe('2.2.0');
  });
});

describe('structural export invariants', () => {
  test('accepts identical baseline and candidate exports with zero regressions', () => {
    const results = compareAccountExports(balancedAccountFixture, fixture());
    expect(results.every((item) => item.status === 'PASS')).toBe(true);
    const comparison = buildComparisonMetrics(evaluationCases[0], balancedAccountFixture, fixture());
    expect(comparison.metrics.every((item) => item.delta === 0)).toBe(true);
  });

  test('permits Phase 1A-style unowned character removal without implementing production filtering', () => {
    const candidate = fixture();
    candidate.characters = candidate.characters.filter((row: any) => row.is_owned);
    const policy = { character: { owned: 'required', unowned: 'optional' } } as const;
    const results = compareAccountExports(balancedAccountFixture, candidate, policy);
    expect(results.every((item) => item.status === 'PASS')).toBe(true);
  });

  test('detects a dropped owned character, weapon, or summon', () => {
    for (const [key, id] of [['characters', 107], ['weapons', 201], ['summons', 301]] as const) {
      const candidate = fixture();
      candidate[key] = candidate[key].filter((row: any) => row.id !== id);
      expect(invariant(compareAccountExports(balancedAccountFixture, candidate), 'Ownership / projection requirements').status).toBe('FAIL');
    }
  });

  test('preserves exact character variant identity by stable ID', () => {
    const candidate = fixture();
    const narmaya = candidate.characters.find((row: any) => row.id === 101);
    narmaya.name = 'Narmaya (Grand)';
    narmaya.version = 'Grand';
    expect(invariant(compareAccountExports(balancedAccountFixture, candidate), 'Variants')).toMatchObject({ status: 'FAIL' });
  });

  test('preserves progression and distinguishes explicit zero, null, and missing fields', () => {
    for (const mutation of [
      (candidate: any) => { candidate.characters.find((row: any) => row.id === 101).awakening_level = 9; },
      (candidate: any) => { delete candidate.characters.find((row: any) => row.id === 101).awakening_level; },
      (candidate: any) => { candidate.profile.master_level = 0; },
      (candidate: any) => { candidate.eternals[0].transcendence_stage = 0; },
      (candidate: any) => { candidate.evokers[0].nwf_weapon_stage = 0; }
    ]) {
      const candidate = fixture();
      mutation(candidate);
      expect(invariant(compareAccountExports(balancedAccountFixture, candidate), 'Progression').status).toBe('FAIL');
    }
  });

  test('detects grid mainhand/basic/extra slot and weapon-reference changes', () => {
    const candidate = fixture();
    candidate.grids.Fire[0].weapons.basic[1].slot_index = 1;
    expect(invariant(compareAccountExports(balancedAccountFixture, candidate), 'Grids').status).toBe('FAIL');
  });

  test('detects team character-slot, MC, and linked-grid changes', () => {
    const candidate = fixture();
    candidate.teams.Fire[0].linked_grid_id = 402;
    expect(invariant(compareAccountExports(balancedAccountFixture, candidate), 'Teams').status).toBe('FAIL');
  });

  test('validates canonical slot ranges, duplicate rules, and entity references', () => {
    expect(validateAccountStructure(balancedAccountFixture).every((item) => item.status === 'PASS')).toBe(true);
    const invalidSlot = fixture();
    invalidSlot.grids.Fire[0].weapons.basic[0].slot_index = 9;
    expect(invariant(validateAccountStructure(invalidSlot), 'Slot validity').status).toBe('FAIL');
    const brokenReference = fixture();
    brokenReference.teams.Fire[0].linked_grid_id = 999;
    expect(invariant(validateAccountStructure(brokenReference), 'Reference integrity').status).toBe('FAIL');
    const falseHighlander = fixture();
    falseHighlander.grids.Earth[0].highlander.ready = true;
    expect(invariant(validateAccountStructure(falseHighlander), 'Highlander rules').details.join(' ')).toContain('basic/extra');
  });
});

describe('production-scale synthetic fixture', () => {
  test('generation is deterministic with stable unique IDs', () => {
    expect(serializeAccountExport(createProductionScaleAccountFixture())).toBe(serializeAccountExport(createProductionScaleAccountFixture()));
    const characters = createSyntheticCharacterRegistry();
    expect(characters[0].id).toBe(10001);
    expect(characters.at(-1)?.id).toBe(10873);
    expect(new Set(characters.map((row) => row.id)).size).toBe(characters.length);
  });

  test('matches the intended production-scale registry and ownership split', () => {
    expect(productionScaleAccountFixture.characters).toHaveLength(873);
    expect(productionScaleAccountFixture.characters.filter((row: any) => row.is_owned)).toHaveLength(122);
    expect(productionScaleAccountFixture.characters.filter((row: any) => !row.is_owned)).toHaveLength(751);
    expect(productionScaleAccountFixture.weapons).toHaveLength(72);
    expect(productionScaleAccountFixture.summons).toHaveLength(36);
  });

  test('preserves crafted variants as distinct stable records', () => {
    const family = productionScaleAccountFixture.characters.filter((row: any) => row.name.startsWith('Percival'));
    expect(family.map((row: any) => [row.id, row.name, row.version, row.is_owned])).toEqual([
      [10001, 'Percival', 'Standard', false],
      [10002, 'Percival (Grand)', 'Grand', true],
      [10003, 'Percival (Summer)', 'Summer', false]
    ]);
  });

  test('distinguishes explicit zero, untracked null, and non-zero progression', () => {
    const byId = new Map(productionScaleAccountFixture.characters.map((row: any) => [row.id, row]));
    expect(byId.get(10009)).toMatchObject({ is_owned: true, level: 0, awakening_level: 0, awakening_type: '' });
    expect(byId.get(10010)).toMatchObject({ is_owned: false, awakening_type: null });
    expect(byId.get(10002)).toMatchObject({ is_owned: true, level: 100, awakening_level: 9 });
    expect(productionScaleAccountFixture.profile.master_level).toBeNull();
  });

  test('keeps grid/team references and canonical slots valid at scale', () => {
    expect(validateAccountStructure(productionScaleAccountFixture).every((item) => item.status === 'PASS')).toBe(true);
    expect(Object.values(productionScaleAccountFixture.grids).flat()).toHaveLength(4);
    expect(Object.values(productionScaleAccountFixture.teams).flat()).toHaveLength(4);
  });

  test('includes mainhand, basic, extra, and an application-valid Highlander grid', () => {
    const highlander = productionScaleAccountFixture.grids.Earth[0];
    expect(highlander.weapons.mainhand[0].slot_index).toBe(0);
    expect(highlander.weapons.basic.map((row: any) => row.slot_index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(highlander.weapons.extra.map((row: any) => row.slot_index)).toEqual([0, 1]);
    expect(highlander.highlander).toMatchObject({ enabled: true, ready: true });
    const participating = [...highlander.weapons.basic, ...highlander.weapons.extra].map((row: any) => row.weapon.id);
    expect(new Set(participating).size).toBe(participating.length);
    expect(highlander.weapons.mainhand[0].weapon.id).toBe(highlander.weapons.basic[0].weapon.id);
  });

  test('produces zero regressions for an identical stress candidate', () => {
    const results = compareAccountExports(productionScaleAccountFixture, structuredClone(productionScaleAccountFixture));
    expect(results.every((item) => item.status === 'PASS')).toBe(true);
    expect(results.flatMap((item) => item.details)).toEqual([]);
  });

  test('uses case-owned projection metadata rather than global ownership assumptions', () => {
    const assessment = evaluationCases.find((item) => item.id === 'stress-account-assessment-001')! as EvalCase;
    const progression = evaluationCases.find((item) => item.id === 'stress-progression-review-003')! as EvalCase;
    expect(assessment.expectedInvariants.projectionPolicy?.character).toEqual({ owned: 'required', unowned: 'optional' });
    expect(progression.expectedInvariants.projectionPolicy?.character).toEqual({ owned: 'required', unowned: 'required' });

    const candidate = structuredClone(productionScaleAccountFixture);
    candidate.characters = candidate.characters.filter((row: any) => row.is_owned);
    expect(compareAccountExports(productionScaleAccountFixture, candidate, assessment.expectedInvariants.projectionPolicy).every((item) => item.status === 'PASS')).toBe(true);
    expect(compareAccountExports(productionScaleAccountFixture, candidate, progression.expectedInvariants.projectionPolicy).some((item) => item.status === 'FAIL')).toBe(true);
  });

  test('requires exact deep equality for every surviving required record', () => {
    const candidate = structuredClone(productionScaleAccountFixture);
    candidate.characters.find((row: any) => row.id === 10002).role_tags = 'mutated';
    expect(invariant(compareAccountExports(productionScaleAccountFixture, candidate), 'Ownership / projection requirements').status).toBe('FAIL');
  });

  test('promotes referenced records to required even under an optional policy', () => {
    const candidate = structuredClone(productionScaleAccountFixture);
    candidate.characters = candidate.characters.filter((row: any) => row.id !== 10011);
    const permissive = { character: { owned: 'optional', unowned: 'optional' } } as const;
    expect(invariant(compareAccountExports(productionScaleAccountFixture, candidate, permissive), 'Ownership / projection requirements').details.join(' ')).toContain('10011');
  });
});

describe('structured recommendation grounding', () => {
  test('validates correct CURRENT, CHANGE, and FUTURE annotations', () => {
    const annotation: StructuredResponseAnnotation = { recommendations: [
      { label: 'CURRENT', entityType: 'character', entityId: 107, canonicalName: 'Athena' },
      { label: 'CHANGE', entityType: 'character', entityId: 109, canonicalName: 'Medusa (Summer)' },
      { label: 'FUTURE', entityType: 'character', entityId: 114, canonicalName: 'Fediel' }
    ] };
    expect(evaluateStructuredResponse(annotation, balancedAccountFixture).every((item) => item.status === 'PASS')).toBe(true);
  });

  test('rejects incorrect CURRENT, CHANGE, and FUTURE annotations', () => {
    const annotation: StructuredResponseAnnotation = { recommendations: [
      { label: 'CURRENT', entityType: 'character', entityId: 109, canonicalName: 'Medusa (Summer)' },
      { label: 'CHANGE', entityType: 'character', entityId: 114, canonicalName: 'Fediel' },
      { label: 'FUTURE', entityType: 'character', entityId: 107, canonicalName: 'Athena' }
    ] };
    const results = evaluateStructuredResponse(annotation, balancedAccountFixture);
    expect(invariant(results, 'Ownership').status).toBe('FAIL');
    expect(invariant(results, 'CURRENT/CHANGE/FUTURE').status).toBe('FAIL');
  });

  test('detects synthetic ownership, variant, and progression violations and accepts valid fixtures', () => {
    const directory = join(import.meta.dir, 'ai-evals/synthetic-responses');
    const expected: Record<string, boolean> = {
      'valid-owned-team.md': true,
      'valid-future-recommendation.md': true,
      'invalid-unowned-character.md': false,
      'invalid-variant-confusion.md': false,
      'invalid-progression-claim.md': false,
      'invalid-current-future-label.md': false
    };
    for (const [filename, valid] of Object.entries(expected)) {
      const markdown = readFileSync(join(directory, filename), 'utf8');
      expect(parseStructuredResponse(markdown)).not.toBeNull();
      expect(analyzeCapturedResponse(markdown, balancedAccountFixture).status).toBe(valid ? 'VERIFIED' : 'POSSIBLE_VIOLATION');
    }
  });

  test('leaves unannotated free-form responses unverified', () => {
    expect(analyzeCapturedResponse('Use someone who can dispel.', balancedAccountFixture)).toEqual({ status: 'UNVERIFIED', results: [] });
  });
});

describe('captured response metadata', () => {
  test('accepts manual metadata including an unknown model', () => {
    expect(validateCapturedResponseRecord({ caseId: 'account-assessment-001', runnerType: 'manual', provider: 'chatgpt', model: 'unknown', capturedAt: '2026-08-16T00:00:00.000Z', response: 'response', candidate: 'phase-3', humanReview: { accountScaleFacts: 'PASS', rawRecordUse: 'UNVERIFIED', notes: 'Manual comparison note.' } })).toBe(true);
  });

  test('rejects malformed captured-response metadata', () => {
    expect(validateCapturedResponseRecord({ caseId: 'missing-case', runnerType: 'api', provider: '', model: '', capturedAt: 'not-a-date', response: 3 })).toBe(false);
    expect(validateCapturedResponseRecord({ caseId: 'account-assessment-001', runnerType: 'manual', provider: 'other', model: 'unknown', capturedAt: '2026-08-16T00:00:00.000Z', response: 'response', candidate: 'phase-4' })).toBe(false);
  });
});
