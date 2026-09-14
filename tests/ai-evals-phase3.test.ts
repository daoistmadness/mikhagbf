import { describe, expect, test } from 'bun:test';
import { buildDerivedSummary, countSummaryLeafFields, DERIVED_SUMMARY_VERSION, SUMMARY_AREAS, validateDerivedSummary } from './ai-evals/derived-summary';
import { evaluationCases } from './ai-evals/cases/cases';
import { balancedAccountFixture, evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';
import { productionScaleAccountFixture } from './ai-evals/fixtures/production-scale-account';
import { serializeAccountExport, summarizeStructuralRegressions } from './ai-evals/harness';
import { buildPhase2Candidate, buildPhase2CandidatePrompt, validateGeneratedTaskContract } from './ai-evals/projections/phase-2';
import { buildPhase3Candidate, buildPhase3CandidatePrompt, DERIVED_SUMMARY_MARKER, PHASE_3_CANDIDATE_METADATA, RAW_ACCOUNT_MARKER, serializeDerivedSummary, validatePhase3Candidate } from './ai-evals/projections/phase-3';
import { AI_TASKS } from './ai-evals/task-modes';
import type { EvalCase } from './ai-evals/types';

const caseById = (id: string) => evaluationCases.find((item) => item.id === id)! as EvalCase;
const stressAssessment = caseById('stress-account-assessment-001');
const stressCandidate = () => buildPhase3Candidate(stressAssessment, productionScaleAccountFixture);

describe('Phase 3 deterministic derived summary', () => {
  test('is versioned, provenance-labeled, deterministic, and compactly task-aware', () => {
    const first = stressCandidate().derivedSummary;
    const second = stressCandidate().derivedSummary;
    expect(first).toEqual(second);
    expect(first).toMatchObject({ version: DERIVED_SUMMARY_VERSION, source: 'deterministic', policy: 'account-assessment-summary-v1' });
    expect(first.included_areas).toEqual([...SUMMARY_AREAS]);
    expect(countSummaryLeafFields(first)).toBeGreaterThan(50);
    expect(PHASE_3_CANDIDATE_METADATA).toMatchObject({ rawRecordsPreserved: true, fieldPruning: false, elementFiltering: false, productionDefault: false });
  });

  test('recomputes account and ownership totals from raw candidate state', () => {
    const { rawAccount, derivedSummary } = stressCandidate();
    expect(derivedSummary.account).toEqual({ rank: 325, default_mc_class: 'Paladin', master_level: null });
    expect(derivedSummary.ownership).toEqual({
      characters: rawAccount.characters.filter((row: any) => row.is_owned).length,
      weapon_registry_entries: rawAccount.weapons.filter((row: any) => row.is_owned).length,
      weapon_copies: rawAccount.weapons.filter((row: any) => row.is_owned).reduce((sum: number, row: any) => sum + row.total_copies, 0),
      summon_registry_entries: rawAccount.summons.filter((row: any) => row.is_owned).length,
      summon_copies: rawAccount.summons.filter((row: any) => row.is_owned).reduce((sum: number, row: any) => sum + row.total_copies, 0)
    });
  });

  test('summarizes owned characters by canonical exported element and version without family inference', () => {
    const characters = stressCandidate().derivedSummary.characters as any;
    const independentlyCounted = Object.fromEntries(['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'].map((element) => [element, productionScaleAccountFixture.characters.filter((row: any) => row.is_owned && row.element === element).length]));
    expect(characters.owned_total).toBe(122);
    expect(characters.owned_by_element).toEqual(independentlyCounted);
    expect(characters.owned_by_version).toEqual({ Event: 25, Grand: 32, Standard: 34, Summer: 31 });
    expect(serializeDerivedSummary(stressCandidate().derivedSummary)).not.toContain('variant_famil');
  });

  test('preserves explicit zero, null, and missing progression as distinct counts', () => {
    const summary = buildDerivedSummary(balancedAccountFixture, AI_TASKS.account_assessment.summaryPolicy);
    const progression = summary.progression_tracking as any;
    expect(progression.owned_character_level).toEqual({ nonzero: 11, zero: 0, null: 0, missing: 0 });
    expect(progression.owned_character_awakening_level).toEqual({ nonzero: 10, zero: 1, null: 0, missing: 0 });

    const altered = structuredClone(balancedAccountFixture);
    altered.characters[0].level = null;
    delete altered.characters[2].level;
    const alteredSummary = buildDerivedSummary(altered, AI_TASKS.account_assessment.summaryPolicy);
    expect((alteredSummary.progression_tracking as any).owned_character_level).toEqual({ nonzero: 9, zero: 0, null: 1, missing: 1 });
  });

  test('summarizes weapon registry entries, copies, usage, elements, and copy records', () => {
    const weapons = stressCandidate().derivedSummary.weapons as any;
    expect(weapons).toMatchObject({ owned_registry_entries: 48, owned_copies: 53, owned_used_in_grids: 32, owned_unused: 16, copy_records: 48 });
    expect(Object.values(weapons.owned_by_element).reduce((sum: number, value) => sum + Number(value), 0)).toBe(48);
  });

  test('summarizes summon registry entries, copies, usage, elements, and copy records', () => {
    const summons = stressCandidate().derivedSummary.summons as any;
    expect(summons).toMatchObject({ owned_registry_entries: 24, owned_copies: 24, owned_used_in_grids: 16, owned_unused: 8, copy_records: 24 });
    expect(Object.values(summons.owned_by_element).reduce((sum: number, value) => sum + Number(value), 0)).toBe(24);
  });

  test('summarizes grids by element, slot population, team links, and canonical Highlander result', () => {
    const grids = stressCandidate().derivedSummary.grids as any;
    expect(grids).toMatchObject({ total: 4, empty: 0, populated: 4, highlander_valid_grid_ids: [40003] });
    expect(grids.by_element).toEqual({ Fire: 1, Water: 1, Earth: 1, Wind: 0, Light: 0, Dark: 1 });
    expect(grids.entries.find((grid: any) => grid.id === 40003)).toMatchObject({ weapon_slots: { mainhand: 1, basic: 6, extra: 2 }, linked_team_count: 1, highlander_enabled: true, highlander_valid: true });
  });

  test('summarizes team completeness, MC configuration, positions, and grid relationships', () => {
    const summary = stressCandidate().derivedSummary;
    const teams = summary.teams as any;
    expect(teams).toMatchObject({ total: 4, complete: 4, incomplete: 0, linked_to_grid: 4, without_grid: 0, mc_configured: 4 });
    expect(teams.entries.every((team: any) => team.frontline_count === 3 && team.backline_count === 2)).toBe(true);
    expect(summary.existing_builds).toHaveLength(4);
    expect(summary.existing_builds?.[0]).toEqual({ team_id: 50001, team_name: 'Synthetic Fire FA Existing Build', element: 'Fire', linked_grid_id: 40001, complete: true });
  });

  test('summarizes Eternal and Evoker tracked state without strategic judgments', () => {
    const summary = stressCandidate().derivedSummary;
    expect(summary.eternals).toEqual({ tracked: 2, obtained: 1, not_obtained: 1, uncap_stage_distribution: { '0': 1, '5': 1 }, transcendence_stage_distribution: { '0': 1, '2': 1 }, transcendence_nonzero: 1 });
    expect(summary.evokers).toEqual({ tracked: 2, obtained: 1, not_obtained: 1, uncap_stage_distribution: { '0': 1, '5': 1 }, sephira_domain_true: 1, nwf_weapon_stage_distribution: { '0': 1, '4': 1 }, providence_key_stage_distribution: { '0': 1, '4': 1 } });
    expect(serializeDerivedSummary(summary)).not.toMatch(/best_full_auto|strength_rating|meta_quality/);
  });

  test('reuses exported readiness facts and reports factual tracking counts', () => {
    const summary = stressCandidate().derivedSummary;
    expect(summary.readiness).toEqual({ source: 'exported_readiness_summary', overall_status: 'ok', incomplete_teams_count: 0, empty_grids_count: 0, failed_check_keys: [] });
    expect(summary.tracking_completeness).toMatchObject({ owned_characters_with_nonzero_level: 121, owned_characters_with_nonzero_awakening: 121, weapon_copy_records: 48, summon_copy_records: 24, grids_configured: 4, teams_configured: 4 });
  });

  test('uses distinct centralized summary policies for each task mode', () => {
    expect(AI_TASKS.account_assessment.summaryPolicy.areas).toContain('eternals');
    expect(AI_TASKS.team_build.summaryPolicy.areas).toContain('existing_builds');
    expect(AI_TASKS.grid_review.summaryPolicy.areas).toEqual(['ownership', 'weapons', 'summons', 'grids', 'teams', 'existing_builds', 'readiness']);
    expect(AI_TASKS.progression_review.summaryPolicy.areas).toContain('progression_tracking');
    expect(AI_TASKS.progression_review.summaryPolicy.areas).not.toContain('existing_builds');
  });

  test('strictly detects summary/raw contradictions', () => {
    const { rawAccount, derivedSummary } = stressCandidate();
    expect(validateDerivedSummary(derivedSummary, rawAccount, AI_TASKS.account_assessment.summaryPolicy)).toEqual([]);
    const corrupted = structuredClone(derivedSummary);
    (corrupted.ownership as any).characters = 121;
    expect(validateDerivedSummary(corrupted, rawAccount, AI_TASKS.account_assessment.summaryPolicy)).toContain('Summary field ownership disagrees with raw account state or policy.');
  });
});

describe('Phase 3 candidate composition and regression gates', () => {
  test('preserves the exact Phase 2 raw account object and raw prompt suffix', () => {
    const phase2Account = buildPhase2Candidate(stressAssessment, productionScaleAccountFixture);
    const phase3 = stressCandidate();
    expect(serializeAccountExport(phase3.rawAccount)).toBe(serializeAccountExport(phase2Account));

    const phase2Prompt = buildPhase2CandidatePrompt(stressAssessment, productionScaleAccountFixture);
    const phase3Prompt = buildPhase3CandidatePrompt(stressAssessment, productionScaleAccountFixture);
    expect(phase3Prompt.slice(phase3Prompt.indexOf(RAW_ACCOUNT_MARKER))).toBe(phase2Prompt.slice(phase2Prompt.indexOf(RAW_ACCOUNT_MARKER)));
    expect(phase3Prompt).toContain(DERIVED_SUMMARY_MARKER);
  });

  test('keeps summary consistency, task contracts, and prior structural counters green for all cases', () => {
    for (const evalCase of evaluationCases as readonly EvalCase[]) {
      const baseline = evaluationFixtures[evalCase.fixture];
      const candidate = buildPhase3Candidate(evalCase, baseline);
      expect(validatePhase3Candidate(evalCase, baseline), evalCase.id).toEqual([]);
      expect(validateGeneratedTaskContract(buildPhase3CandidatePrompt(evalCase, baseline), evalCase), evalCase.id).toEqual({ modeMatches: true, missingRequiredSections: [], presentForbiddenMarkers: [] });
      expect(summarizeStructuralRegressions(baseline, candidate.rawAccount, evalCase.expectedInvariants.projectionPolicy).total, evalCase.id).toBe(0);
    }
  });

  test('generates byte-identical summary and prompt output repeatedly', () => {
    const first = buildPhase3CandidatePrompt(stressAssessment, productionScaleAccountFixture);
    expect(buildPhase3CandidatePrompt(stressAssessment, productionScaleAccountFixture)).toBe(first);
    expect(serializeDerivedSummary(stressCandidate().derivedSummary)).toBe(serializeDerivedSummary(stressCandidate().derivedSummary));
  });
});
