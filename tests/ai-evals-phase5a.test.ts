import { describe, expect, test } from 'bun:test';
import { evaluationCases } from './ai-evals/cases/cases';
import { evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';
import { buildEvaluationPrompt, serializeAccountExport, utf8Bytes } from './ai-evals/harness';
import { buildPhase1aCandidatePrompt } from './ai-evals/projections/phase-1a';
import { buildPhase2CandidatePrompt } from './ai-evals/projections/phase-2';
import { buildPhase3CandidatePrompt } from './ai-evals/projections/phase-3';
import { buildPhase4bCandidate, buildPhase4bCandidatePrompt } from './ai-evals/projections/phase-4b';
import {
  auditPhase4bCase,
  attributeRawDatasetBytes,
  buildTaskEvidenceAudit,
  measureCharacterRegistryPremium,
  PRE_PHASE_5_STRESS_PROMPT_BYTES,
  validateDeterministicAttribution
} from './ai-evals/task-evidence/audit';
import {
  DECLARED_EVIDENCE_SCOPES,
  EVIDENCE_DATASETS,
  FUTURE_ACQUISITION_AUDIT_CASE,
  getTaskEvidenceContract,
  resolveCaseEvidenceContract,
  resolveEvidenceDecision,
  TASK_EVIDENCE_CONTRACTS,
  TASK_EVIDENCE_VERSION,
  validateTaskEvidenceContract
} from './ai-evals/task-evidence/contract';
import { buildEvidenceDependencyGraph, resolveReferenceClosure } from './ai-evals/task-evidence/dependencies';
import type { AccountExport, EvalCase } from './ai-evals/types';

function caseById(id: string) {
  return evaluationCases.find((row) => row.id === id)!;
}

describe('task-evidence-v1 contract coverage', () => {
  test('classifies every task mode, declared scope, and dataset with no contract errors', () => {
    expect(TASK_EVIDENCE_VERSION).toBe('task-evidence-v1');
    expect(validateTaskEvidenceContract()).toEqual([]);
    expect(new Set(TASK_EVIDENCE_CONTRACTS.map((row) => row.mode))).toEqual(new Set(['account_assessment', 'team_build', 'grid_review', 'progression_review']));
    expect(new Set(TASK_EVIDENCE_CONTRACTS.map((row) => row.scope))).toEqual(new Set(DECLARED_EVIDENCE_SCOPES));
    for (const contract of TASK_EVIDENCE_CONTRACTS) expect(Object.keys(contract.datasets)).toHaveLength(EVIDENCE_DATASETS.length);
  });

  test('preserves unknown evidence and validates explicit case overrides', () => {
    const base = getTaskEvidenceContract('account_assessment', 'current_account');
    expect(resolveEvidenceDecision(base, 'future.unknown.dataset').requirement).toBe('unknown_preserve');
    const source = caseById('account-assessment-001');
    const overridden: EvalCase = { ...source, evidenceOverrides: { readiness: { requirement: 'summary_sufficient_candidate', reason: 'Explicit sanitized audit override.' } } };
    expect(resolveCaseEvidenceContract(overridden).datasets.readiness.requirement).toBe('summary_sufficient_candidate');
    expect(() => resolveCaseEvidenceContract({ ...source, evidenceOverrides: { 'unknown.path': { requirement: 'optional_candidate', reason: 'invalid' } } })).toThrow();
  });

  test('gives every generated case one explicit valid evidence scope', () => {
    expect(evaluationCases).toHaveLength(18);
    for (const evalCase of evaluationCases) {
      expect(DECLARED_EVIDENCE_SCOPES).toContain(evalCase.evidenceScope);
      expect(() => resolveCaseEvidenceContract(evalCase)).not.toThrow();
    }
  });
});

describe('mode and scope evidence decisions', () => {
  test('keeps owned characters raw-required for account assessment', () => {
    expect(getTaskEvidenceContract('account_assessment', 'current_account').datasets['characters.owned'].requirement).toBe('raw_required');
  });

  test('does not automatically require unowned characters for current-owned team building', () => {
    const contract = getTaskEvidenceContract('team_build', 'current_owned_only');
    expect(contract.datasets['characters.unowned'].requirement).toBe('optional_candidate');
    expect(contract.datasets['characters.target_element_owned'].requirement).toBe('raw_required');
    expect(contract.datasets['characters.off_element_owned'].requirement).toBe('unknown_preserve');
  });

  test('distinguishes current progression from future acquisition', () => {
    const current = getTaskEvidenceContract('progression_review', 'current_account');
    const future = getTaskEvidenceContract('progression_review', 'future_acquisition');
    expect(current.datasets['characters.unowned'].requirement).toBe('optional_candidate');
    expect(future.datasets['characters.unowned'].requirement).toBe('raw_required');
    expect(FUTURE_ACQUISITION_AUDIT_CASE.evidenceScope).toBe('future_acquisition');
  });

  test('requires the reviewed grid and linked build evidence without requiring the full character roster', () => {
    const contract = getTaskEvidenceContract('grid_review', 'existing_build');
    expect(contract.datasets['grids.target'].requirement).toBe('raw_required');
    expect(contract.datasets['weapons.grid_referenced'].requirement).toBe('raw_required');
    expect(contract.datasets['teams.linked'].requirement).toBe('raw_required');
    expect(contract.datasets['characters.owned'].requirement).toBe('optional_candidate');
    expect(contract.datasets['weapons.other_owned'].requirement).toBe('unknown_preserve');
  });

  test('keeps target existing builds raw-required', () => {
    const contract = getTaskEvidenceContract('team_build', 'existing_build');
    expect(contract.datasets['teams.target'].requirement).toBe('raw_required');
    expect(contract.datasets['grids.linked'].requirement).toBe('raw_required');
    expect(contract.datasets.mc_configuration.requirement).toBe('raw_required');
  });
});

describe('stable-ID reference dependency closure', () => {
  test('follows team characters, linked grids, grid weapons, and grid summons', () => {
    const graph = buildEvidenceDependencyGraph(evaluationFixtures['balanced-account']);
    expect(graph.dangling).toEqual([]);
    expect(new Set(graph.references.map((row) => row.type))).toEqual(new Set(['team_character', 'team_linked_grid', 'grid_weapon', 'grid_summon']));
    const closure = resolveReferenceClosure(graph, ['team:501']);
    expect(closure).toContain('character:107');
    expect(closure).toContain('grid:401');
    expect(closure).toContain('weapon:201');
    expect(closure).toContain('summon:301');
  });

  test('detects dangling character, grid, weapon, and summon references', () => {
    const invalid = structuredClone(evaluationFixtures['balanced-account']);
    invalid.teams.Fire[0].characters[0].character_id = 999901;
    invalid.teams.Fire[0].linked_grid_id = 999902;
    invalid.grids.Fire[0].weapons.basic[0].weapon.id = 999903;
    invalid.grids.Fire[0].summons.main[0].summon.id = 999904;
    const graph = buildEvidenceDependencyGraph(invalid);
    expect(new Set(graph.dangling.map((row) => row.type))).toEqual(new Set(['team_character', 'team_linked_grid', 'grid_weapon', 'grid_summon']));
  });
});

describe('Phase 4B payload attribution and theoretical opportunities', () => {
  test('attributes exact deterministic bytes across every raw section', () => {
    const result = auditPhase4bCase(caseById('stress-account-assessment-001'));
    expect(result.rawBytes).toBe(70050);
    expect(result.sections.reduce((sum, row) => sum + row.bytes, 0)).toBe(result.rawBytes);
    expect(result.sections.find((row) => row.section === 'characters')).toMatchObject({ rows: 122, bytes: 23952 });
    expect(validateDeterministicAttribution(caseById('stress-account-assessment-001'))).toBeTrue();
    expect(attributeRawDatasetBytes(result.caseId ? buildPhase4bRaw(caseById(result.caseId)) : {}).reduce((sum, row) => sum + row.bytes, 0)).toBe(result.rawBytes);
  });

  test('answers the current-progression unowned-row question and measures only a theoretical opportunity', () => {
    const result = auditPhase4bCase(caseById('stress-progression-review-003'));
    expect(result.contract.datasets['characters.unowned'].requirement).toBe('optional_candidate');
    expect(result.characterRegistry).toMatchObject({ totalRows: 873, ownedRows: 122, unownedRows: 751, exactUnownedRemovalOpportunityBytes: 176020 });
    expect(result.sections.find((row) => row.section === 'characters')).toMatchObject({ rows: 873, bytes: 199972 });
    expect(measureCharacterRegistryPremium(buildPhase4bRaw(caseById('stress-progression-review-003')))).toEqual(result.characterRegistry);
  });

  test('reports zero audit and closure failures', () => {
    const audit = buildTaskEvidenceAudit();
    expect(audit.counters).toEqual({ unclassifiedEvidenceDependencies: 0, invalidCaseEvidenceScopes: 0, referenceClosureFailures: 0, nondeterministicByteAttribution: 0 });
    expect(audit.cases).toHaveLength(18);
    expect(audit.auditOnlyCases).toHaveLength(1);
  });
});

function buildPhase4bRaw(evalCase: EvalCase): AccountExport {
  const baseline = evaluationFixtures[evalCase.fixture];
  return buildPhase4bCandidate(evalCase, baseline).sparseRawAccount;
}

describe('prior candidate immutability', () => {
  test('keeps all established stress account-assessment prompt bytes unchanged', () => {
    const evalCase = caseById('stress-account-assessment-001');
    const baseline = evaluationFixtures[evalCase.fixture];
    expect({
      baseline: utf8Bytes(buildEvaluationPrompt(evalCase, baseline)),
      phase1a: utf8Bytes(buildPhase1aCandidatePrompt(evalCase, baseline)),
      phase2: utf8Bytes(buildPhase2CandidatePrompt(evalCase, baseline)),
      phase3: utf8Bytes(buildPhase3CandidatePrompt(evalCase, baseline)),
      phase4b: utf8Bytes(buildPhase4bCandidatePrompt(evalCase, baseline))
    }).toEqual(PRE_PHASE_5_STRESS_PROMPT_BYTES);
    expect(utf8Bytes(serializeAccountExport(buildPhase4bRaw(evalCase)))).toBe(70050);
  });
});
