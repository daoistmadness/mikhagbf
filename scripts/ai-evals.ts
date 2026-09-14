import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { evaluationCases } from '../tests/ai-evals/cases/cases';
import { evaluationFixtures } from '../tests/ai-evals/fixtures/sanitized-accounts';
import { analyzeCapturedResponse, buildComparisonMetrics, buildEvaluationPrompt, compareAccountExports, estimateTokensApprox, measureEvaluationCase, parseStructuredResponse, serializeAccountExport, summarizeStructuralRegressions, utf8Bytes, validateAccountStructure, validateCapturedResponseRecord, validateEvaluationCases } from '../tests/ai-evals/harness';
import { countSummaryLeafFields, SUMMARY_AREAS } from '../tests/ai-evals/derived-summary';
import { buildPhase1aCandidate, buildPhase1aCandidatePrompt, PHASE_1A_CANDIDATE_METADATA } from '../tests/ai-evals/projections/phase-1a';
import { buildPhase2Candidate, buildPhase2CandidatePrompt, PHASE_2_CANDIDATE_METADATA, validateGeneratedTaskContract } from '../tests/ai-evals/projections/phase-2';
import { buildPhase3Candidate, buildPhase3CandidatePrompt, PHASE_3_CANDIDATE_METADATA, serializeDerivedSummary, validatePhase3Candidate } from '../tests/ai-evals/projections/phase-3';
import { buildPhase4bCandidate, buildPhase4bCandidatePrompt, PHASE_4B_CANDIDATE_METADATA, SPARSE_SEMANTICS_TEXT, validatePhase4bCandidate } from '../tests/ai-evals/projections/phase-4b';
import { buildPhase5bCandidate, buildPhase5bCandidatePrompt, PHASE_5B_CANDIDATE_METADATA, TASK_EVIDENCE_PROJECTION_TEXT, validatePhase5bCandidate } from '../tests/ai-evals/projections/phase-5b';
import { evaluateTaskAdherence } from '../tests/ai-evals/task-adherence';
import { AI_TASK_MODES, AI_TASKS } from '../tests/ai-evals/task-modes';
import { buildFieldSemanticsAudit, renderFieldSemanticsReport, validateFieldSemanticsAudit } from '../tests/ai-evals/field-semantics/audit';
import { buildFieldSemanticsV1OmissionContract } from '../tests/ai-evals/field-semantics/contract';
import type { AiTaskMode } from '../tests/ai-evals/types';
import type { EvalCase } from '../tests/ai-evals/types';
import { attributeRawDatasetBytes, buildTaskEvidenceAudit, PRE_PHASE_5_STRESS_PROMPT_BYTES } from '../tests/ai-evals/task-evidence/audit';
import { EVIDENCE_DATASETS, FUTURE_ACQUISITION_AUDIT_CASE, getTaskEvidenceContract, TASK_EVIDENCE_CONTRACTS, TASK_EVIDENCE_VERSION } from '../tests/ai-evals/task-evidence/contract';

const root = join(import.meta.dir, '../tests/ai-evals');
const generatedDir = join(root, 'generated');
const baselineDir = join(root, 'baselines');
const reportsDir = join(root, 'reports');
const phase1aDir = join(root, 'candidates/phase-1a');
const phase1aGeneratedDir = join(phase1aDir, 'generated');
const phase2Dir = join(root, 'candidates/phase-2');
const phase2GeneratedDir = join(phase2Dir, 'generated');
const phase3Dir = join(root, 'candidates/phase-3');
const phase3GeneratedDir = join(phase3Dir, 'generated');
const phase4aDir = join(root, 'candidates/phase-4a');
const phase4bDir = join(root, 'candidates/phase-4b');
const phase4bGeneratedDir = join(phase4bDir, 'generated');
const phase5aDir = join(root, 'candidates/phase-5a');
const phase5bDir = join(root, 'candidates/phase-5b');
const phase5bGeneratedDir = join(phase5bDir, 'generated');
const startedAt = performance.now();

function ensureDirectories() {
  for (const directory of [generatedDir, baselineDir, reportsDir]) mkdirSync(directory, { recursive: true });
}

function generatePrompts() {
  ensureDirectories();
  for (const evalCase of evaluationCases) writeFileSync(join(generatedDir, `${evalCase.id}.md`), buildEvaluationPrompt(evalCase));
  console.log(`Generated ${evaluationCases.length} production prompts in ${generatedDir}.`);
}

function writeBaseline() {
  ensureDirectories();
  const metrics = evaluationCases.map((evalCase) => measureEvaluationCase(evalCase));
  const comparisons = evaluationCases.map((evalCase) => {
    const fixture = evaluationFixtures[evalCase.fixture];
    return buildComparisonMetrics(evalCase, fixture, structuredClone(fixture));
  });
  writeFileSync(join(baselineDir, 'structural-baseline.json'), `${JSON.stringify({
    generatedFrom: 'sanitized deterministic fixtures',
    tokenEstimate: 'ceil(UTF-8 bytes / 4)',
    standardMetrics: metrics.filter((item) => item.fixture !== 'production-scale-account'),
    stressMetrics: metrics.filter((item) => item.fixture === 'production-scale-account'),
    metrics
  }, null, 2)}\n`);
  writeFileSync(join(baselineDir, 'identical-candidate-comparison.json'), `${JSON.stringify(comparisons, null, 2)}\n`);
  console.log(`Wrote structural baseline and identical-candidate comparison for ${metrics.length} cases.`);
}

const syntheticExpectations: Record<string, 'PASS' | 'FAIL'> = {
  'valid-owned-team.md': 'PASS',
  'valid-future-recommendation.md': 'PASS',
  'invalid-unowned-character.md': 'FAIL',
  'invalid-variant-confusion.md': 'FAIL',
  'invalid-progression-claim.md': 'FAIL',
  'invalid-current-future-label.md': 'FAIL'
};

const taskSyntheticExpectations: Record<string, { mode: AiTaskMode; status: 'PASS' | 'FAIL' }> = {
  'correct-account-assessment.md': { mode: 'account_assessment', status: 'PASS' },
  'incorrect-account-assessment.md': { mode: 'account_assessment', status: 'FAIL' },
  'correct-team-build.md': { mode: 'team_build', status: 'PASS' },
  'incorrect-grid-review.md': { mode: 'grid_review', status: 'FAIL' },
  'correct-progression-review.md': { mode: 'progression_review', status: 'PASS' }
};

function runChecks() {
  const errors = validateEvaluationCases();
  for (const evalCase of evaluationCases) {
    const fixture = evaluationFixtures[evalCase.fixture];
    const invariants = compareAccountExports(fixture, structuredClone(fixture));
    for (const invariant of invariants) if (invariant.status !== 'PASS') errors.push(`${evalCase.id}: identical comparison failed ${invariant.name}`);
  }

  for (const evalCase of evaluationCases) {
    const baseline = evaluationFixtures[evalCase.fixture];
    const candidate = buildPhase3Candidate(evalCase, baseline);
    for (const error of validatePhase3Candidate(evalCase, baseline)) errors.push(`${evalCase.id}: ${error}`);
    if (serializeAccountExport(candidate.rawAccount) !== serializeAccountExport(buildPhase2Candidate(evalCase, baseline))) errors.push(`${evalCase.id}: Phase 3 raw account differs from Phase 2`);
    if (serializeDerivedSummary(candidate.derivedSummary) !== serializeDerivedSummary(buildPhase3Candidate(evalCase, baseline).derivedSummary)) errors.push(`${evalCase.id}: Phase 3 summary is nondeterministic`);
  }
  for (const [name, fixture] of Object.entries(evaluationFixtures)) {
    for (const check of validateAccountStructure(fixture)) if (check.status !== 'PASS') errors.push(`${name}: ${check.name}: ${check.details.join(' ')}`);
  }

  for (const evalCase of evaluationCases) {
    const prompt = buildPhase2CandidatePrompt(evalCase, evaluationFixtures[evalCase.fixture]);
    const validation = validateGeneratedTaskContract(prompt, evalCase);
    if (!validation.modeMatches) errors.push(`${evalCase.id}: Phase 2 contract mode/version marker mismatch`);
    for (const section of validation.missingRequiredSections) errors.push(`${evalCase.id}: missing required contract section ${section}`);
    for (const marker of validation.presentForbiddenMarkers) errors.push(`${evalCase.id}: forced irrelevant contract marker ${marker}`);
  }

  const taskSyntheticDir = join(root, 'synthetic-contract-responses');
  for (const [filename, expected] of Object.entries(taskSyntheticExpectations)) {
    const response = readFileSync(join(taskSyntheticDir, filename), 'utf8');
    const actual = evaluateTaskAdherence(response, expected.mode).status;
    if (actual !== expected.status) errors.push(`${filename}: expected task adherence ${expected.status}, received ${actual}`);
  }

  const syntheticDir = join(root, 'synthetic-responses');
  for (const [filename, expected] of Object.entries(syntheticExpectations)) {
    const markdown = readFileSync(join(syntheticDir, filename), 'utf8');
    const annotation = parseStructuredResponse(markdown);
    if (!annotation) {
      errors.push(`${filename}: missing ai-eval annotation`);
      continue;
    }
    const results = analyzeCapturedResponse(markdown, evaluationFixtures['balanced-account']).results;
    const actual = results.some((item) => item.status === 'FAIL') ? 'FAIL' : 'PASS';
    if (actual !== expected) errors.push(`${filename}: expected ${expected}, received ${actual}`);
  }

  const capturedRoot = join(root, 'captured-responses');
  for (const provider of ['chatgpt', 'claude', 'gemini', 'other']) {
    const directory = join(capturedRoot, provider);
    if (!existsSync(directory)) continue;
    for (const filename of readdirSync(directory).filter((name) => name.endsWith('.json'))) {
      try {
        const value = JSON.parse(readFileSync(join(directory, filename), 'utf8'));
        if (!validateCapturedResponseRecord(value)) errors.push(`${provider}/${filename}: malformed captured-response metadata`);
        else {
          const evalCase = evaluationCases.find((item) => item.id === value.caseId)!;
          const analysis = analyzeCapturedResponse(value.response, evaluationFixtures[evalCase.fixture]);
          const taskAnalysis = evaluateTaskAdherence(value.response, evalCase.taskMode);
          console.log(`Captured ${provider}/${filename}: grounding=${analysis.status}, task=${taskAnalysis.status}`);
        }
      } catch {
        errors.push(`${provider}/${filename}: invalid JSON`);
      }
    }
  }

  if (errors.length > 0) {
    for (const error of errors) console.error(`FAIL: ${error}`);
    throw new Error(`${errors.length} AI evaluation check(s) failed.`);
  }
  console.log(`PASS: ${evaluationCases.length} cases, identical comparisons, ${Object.keys(syntheticExpectations).length} grounding responses, ${Object.keys(taskSyntheticExpectations).length} task-contract responses, and captured metadata.`);
}

function average(values: number[]) {
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function median(values: number[]) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function writeReport() {
  ensureDirectories();
  const metrics = evaluationCases.map((evalCase) => measureEvaluationCase(evalCase));
  const standard = metrics.filter((item) => item.fixture !== 'production-scale-account');
  const stress = metrics.filter((item) => item.fixture === 'production-scale-account');
  const largestStandard = standard.reduce((current, item) => item.fullPromptBytes > current.fullPromptBytes ? item : current);
  const total = (rows: typeof metrics, key: keyof typeof metrics[number]) => rows.reduce((sum, item) => sum + Number(item[key]), 0);
  const standardRows = standard.map((item) => `| ${item.caseId} | ${item.taskType} | ${item.fullPromptBytes} | ${item.accountDataBytes} | ${item.characterRecordCount} | ${item.ownedCharacterCount} | ${item.unownedCharacterCount} | ${item.estimatedTokensApprox} |`).join('\n');
  const stressRows = stress.map((item) => `| ${item.caseId} | ${item.taskType} | ${item.fullPromptBytes} | ${item.accountDataBytes} | ${item.estimatedTokensApprox} | ${item.characterRecordCount} | ${item.ownedCharacterCount} | ${item.unownedCharacterCount} | ${item.weaponRecordCount} | ${item.summonRecordCount} | ${item.gridCount} | ${item.teamCount} |`).join('\n');
  const stressFixture = stress[0];
  const unownedRatio = (stressFixture.unownedCharacterCount / stressFixture.characterRecordCount) * 100;
  const stressAccount = evaluationFixtures['production-scale-account'];
  const stressChecks = [...compareAccountExports(stressAccount, structuredClone(stressAccount)), ...validateAccountStructure(stressAccount)];
  const regressionCount = stressChecks.filter((item) => item.status === 'FAIL').length;
  const report = `# Phase 0A.1 AI Evaluation Baseline\n\nGenerated entirely from sanitized deterministic fixtures. No external model was called. Token estimates use \`ceil(UTF-8 prompt bytes / 4)\` and are not exact provider token counts.\n\n## Standard Cases\n\n| Case | Task | Prompt Bytes | Account Bytes | Characters | Owned | Unowned | Est. Tokens (Approx) |\n| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |\n${standardRows}\n\n- Standard case count: ${standard.length}\n- Average prompt bytes: ${average(standard.map((item) => item.fullPromptBytes))}\n- Median prompt bytes: ${median(standard.map((item) => item.fullPromptBytes))}\n- Largest standard prompt: ${largestStandard.caseId} (${largestStandard.fullPromptBytes} bytes)\n- Average account payload bytes: ${average(standard.map((item) => item.accountDataBytes))}\n- Average estimated tokens (approx): ${average(standard.map((item) => item.estimatedTokensApprox))}\n- Character records transmitted across standard cases: ${total(standard, 'characterRecordCount')} (${total(standard, 'ownedCharacterCount')} owned, ${total(standard, 'unownedCharacterCount')} unowned)\n\n## Phase 0A.1 Stress Baseline\n\n| Case | Task | Prompt Bytes | Account Bytes | Est. Tokens (Approx) | Characters | Owned | Unowned | Weapons | Summons | Grids | Teams |\n| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n${stressRows}\n\n- Stress case count: ${stress.length}\n- Stress fixture characters: ${stressFixture.characterRecordCount}\n- Owned characters: ${stressFixture.ownedCharacterCount}\n- Unowned characters: ${stressFixture.unownedCharacterCount}\n- Unowned percentage: ${unownedRatio.toFixed(1)}%\n- Weapons: ${stressFixture.weaponRecordCount}\n- Summons: ${stressFixture.summonRecordCount}\n- Grids: ${stressFixture.gridCount}\n- Teams: ${stressFixture.teamCount}\n- Account payload: ${stressFixture.accountDataBytes} bytes\n- Full prompt (assessment case): ${stressFixture.fullPromptBytes} bytes\n- Estimated tokens (approx): ${stressFixture.estimatedTokensApprox}\n\n### Structural Validation\n\n- Required records valid: ${stressChecks.find((item) => item.name === 'Ownership / projection requirements')?.status ?? 'N/A'}\n- Variant preservation: ${stressChecks.find((item) => item.name === 'Variants')?.status ?? 'N/A'}\n- Progression semantics: ${stressChecks.find((item) => item.name === 'Progression')?.status ?? 'N/A'}\n- Grid preservation: ${stressChecks.find((item) => item.name === 'Grids')?.status ?? 'N/A'}\n- Team preservation: ${stressChecks.find((item) => item.name === 'Teams')?.status ?? 'N/A'}\n- Reference integrity: ${stressChecks.find((item) => item.name === 'Reference integrity')?.status ?? 'N/A'}\n- Canonical slots: ${stressChecks.find((item) => item.name === 'Slot validity')?.status ?? 'N/A'}\n- Highlander rules: ${stressChecks.find((item) => item.name === 'Highlander rules')?.status ?? 'N/A'}\n- Identical-candidate regression count: ${regressionCount}\n\n### Structural Opportunity Only\n\n- Current total character rows: ${stressFixture.characterRecordCount}\n- Owned character rows: ${stressFixture.ownedCharacterCount}\n- Potential projection-optional unowned rows: ${stressFixture.unownedCharacterCount}\n- Potential row-count reduction: ${unownedRatio.toFixed(1)}%\n\nThis is a record-count opportunity only. No candidate export has been generated and no token savings are claimed.\n\n## Projection Policy\n\nRemoval eligibility is case-owned metadata with \`required\`, \`optional\`, and \`forbidden\` states. The safe default is \`required\`. Surviving optional records must remain deeply equal, and any entity referenced by an included team or grid is promoted to required.\n\n## Invariant Coverage\n\n- Ownership/projection requirements: policy-driven for characters, weapons, and summons; required and surviving optional records remain structurally exact.\n- Variants: stable character IDs plus exact canonical name/version checks.\n- Progression: character, weapon-copy, summon-copy, profile/MC, Eternal, and Evoker state with missing/null/zero distinctions.\n- Grids: exact identity, mainhand/basic/extra groups, canonical slot indices, weapon references, summon assignments, and Highlander rules.\n- Teams: exact identity, element, character slots, linked grids, and MC configuration.\n- CURRENT/CHANGE/FUTURE: explicit machine-readable annotations.\n\n## Synthetic Evaluator Tests\n\n- Valid cases correctly accepted: 2.\n- Invalid cases correctly rejected: 4.\n- Known limitation: arbitrary natural-language grounding is not claimed. Free-form captured prose is \`UNVERIFIED\` without an explicit annotation; malformed annotations are \`POSSIBLE_VIOLATION\`.\n\n## Phase 1A Readiness\n\nReady to test filtering only projection-optional unowned character records while preserving the exact schema and contents of every surviving required record. Phase 1A filtering is not implemented here.\n`;
  writeFileSync(join(reportsDir, 'baseline.md'), report);
  console.log(`Wrote baseline report to ${join(reportsDir, 'baseline.md')}.`);
}

function reduction(baseline: number, candidate: number) {
  return {
    baseline,
    candidate,
    delta: candidate - baseline,
    reduction: baseline - candidate,
    reductionPercent: baseline === 0 ? 0 : ((baseline - candidate) / baseline) * 100
  };
}

function buildPhase1aComparison(evalCase: EvalCase) {
  const baseline = evaluationFixtures[evalCase.fixture];
  const candidate = buildPhase1aCandidate(evalCase, baseline);
  const baselineMetrics = measureEvaluationCase(evalCase, baseline);
  const candidateMetrics = measureEvaluationCase(evalCase, candidate);
  const structural = summarizeStructuralRegressions(baseline, candidate, evalCase.expectedInvariants.projectionPolicy);
  return {
    caseId: evalCase.id,
    taskType: evalCase.taskType,
    fixture: evalCase.fixture,
    projectionPolicy: evalCase.expectedInvariants.projectionPolicy ?? null,
    metrics: {
      characterRecords: reduction(baselineMetrics.characterRecordCount, candidateMetrics.characterRecordCount),
      accountBytes: reduction(baselineMetrics.accountDataBytes, candidateMetrics.accountDataBytes),
      promptBytes: reduction(baselineMetrics.fullPromptBytes, candidateMetrics.fullPromptBytes),
      estimatedTokensApprox: reduction(baselineMetrics.estimatedTokensApprox, candidateMetrics.estimatedTokensApprox)
    },
    baselineOwnedCharacters: baselineMetrics.ownedCharacterCount,
    requiredCharacters: candidateMetrics.characterRecordCount,
    optionalRowsRemoved: baselineMetrics.characterRecordCount - candidateMetrics.characterRecordCount,
    regressions: structural.counters,
    totalRegressions: structural.total,
    invariantResults: structural.results
  };
}

function averageNumber(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatAggregate(rows: ReturnType<typeof buildPhase1aComparison>[]) {
  const aggregateMetric = (key: keyof ReturnType<typeof buildPhase1aComparison>['metrics']) => ({
    averageReduction: Math.round(averageNumber(rows.map((row) => row.metrics[key].reduction))),
    averageReductionPercent: averageNumber(rows.map((row) => row.metrics[key].reductionPercent)),
    minimumReductionPercent: Math.min(...rows.map((row) => row.metrics[key].reductionPercent)),
    maximumReductionPercent: Math.max(...rows.map((row) => row.metrics[key].reductionPercent))
  });
  return {
    promptBytes: aggregateMetric('promptBytes'),
    accountBytes: aggregateMetric('accountBytes'),
    estimatedTokensApprox: aggregateMetric('estimatedTokensApprox'),
    characterRecords: aggregateMetric('characterRecords')
  };
}

function writePhase1aCandidate() {
  mkdirSync(phase1aGeneratedDir, { recursive: true });
  const comparisons = evaluationCases.map((evalCase) => {
    const baseline = evaluationFixtures[evalCase.fixture];
    writeFileSync(join(phase1aGeneratedDir, `${evalCase.id}.md`), buildPhase1aCandidatePrompt(evalCase, baseline));
    return buildPhase1aComparison(evalCase);
  });
  const standard = comparisons.filter((item) => item.fixture !== 'production-scale-account');
  const stress = comparisons.filter((item) => item.fixture === 'production-scale-account');
  const artifact = {
    metadata: PHASE_1A_CANDIDATE_METADATA,
    baselineArtifactsPreservedAt: 'tests/ai-evals/baselines',
    standardAggregate: formatAggregate(standard),
    stressAggregate: formatAggregate(stress),
    comparisons
  };
  writeFileSync(join(phase1aDir, 'metadata.json'), `${JSON.stringify(PHASE_1A_CANDIDATE_METADATA, null, 2)}\n`);
  writeFileSync(join(phase1aDir, 'comparisons.json'), `${JSON.stringify(artifact, null, 2)}\n`);

  const rows = (items: typeof comparisons) => items.map((item) => `| ${item.caseId} | ${item.metrics.characterRecords.baseline} | ${item.metrics.characterRecords.candidate} | ${item.metrics.characterRecords.reductionPercent.toFixed(1)}% | ${item.metrics.accountBytes.baseline} | ${item.metrics.accountBytes.candidate} | ${item.metrics.accountBytes.reductionPercent.toFixed(1)}% | ${item.metrics.promptBytes.baseline} | ${item.metrics.promptBytes.candidate} | ${item.metrics.promptBytes.reductionPercent.toFixed(1)}% | ${item.metrics.estimatedTokensApprox.baseline} | ${item.metrics.estimatedTokensApprox.candidate} | ${item.metrics.estimatedTokensApprox.reductionPercent.toFixed(1)}% | ${item.totalRegressions} |`).join('\n');
  const aggregateLines = (title: string, aggregate: ReturnType<typeof formatAggregate>) => `### ${title}\n\n| Metric | Average Reduction | Average | Range |\n| --- | ---: | ---: | ---: |\n| Prompt bytes | ${aggregate.promptBytes.averageReduction} | ${aggregate.promptBytes.averageReductionPercent.toFixed(1)}% | ${aggregate.promptBytes.minimumReductionPercent.toFixed(1)}–${aggregate.promptBytes.maximumReductionPercent.toFixed(1)}% |\n| Account bytes | ${aggregate.accountBytes.averageReduction} | ${aggregate.accountBytes.averageReductionPercent.toFixed(1)}% | ${aggregate.accountBytes.minimumReductionPercent.toFixed(1)}–${aggregate.accountBytes.maximumReductionPercent.toFixed(1)}% |\n| Estimated tokens (approx) | ${aggregate.estimatedTokensApprox.averageReduction} | ${aggregate.estimatedTokensApprox.averageReductionPercent.toFixed(1)}% | ${aggregate.estimatedTokensApprox.minimumReductionPercent.toFixed(1)}–${aggregate.estimatedTokensApprox.maximumReductionPercent.toFixed(1)}% |\n| Character rows | ${aggregate.characterRecords.averageReduction} | ${aggregate.characterRecords.averageReductionPercent.toFixed(1)}% | ${aggregate.characterRecords.minimumReductionPercent.toFixed(1)}–${aggregate.characterRecords.maximumReductionPercent.toFixed(1)}% |`;
  const counterKeys = Object.keys(comparisons[0].regressions) as Array<keyof typeof comparisons[number]['regressions']>;
  const totalCounter = (key: typeof counterKeys[number]) => comparisons.reduce((sum, item) => sum + item.regressions[key], 0);
  const stressDetails = stress.map((item) => `### ${item.caseId}\n\n| Metric | Baseline | Phase 1A | Delta | Reduction |\n| --- | ---: | ---: | ---: | ---: |\n| Character records | ${item.metrics.characterRecords.baseline} | ${item.metrics.characterRecords.candidate} | ${item.metrics.characterRecords.delta} | ${item.metrics.characterRecords.reductionPercent.toFixed(1)}% |\n| Owned character records | ${item.baselineOwnedCharacters} | ${item.baselineOwnedCharacters} | 0 | 0.0% |\n| Policy-required records | ${item.requiredCharacters} | ${item.requiredCharacters} | 0 | 0.0% |\n| Optional rows removed | ${item.optionalRowsRemoved} | 0 | -${item.optionalRowsRemoved} | ${item.metrics.characterRecords.reductionPercent.toFixed(1)}% |\n| Account payload bytes | ${item.metrics.accountBytes.baseline} | ${item.metrics.accountBytes.candidate} | ${item.metrics.accountBytes.delta} | ${item.metrics.accountBytes.reductionPercent.toFixed(1)}% |\n| Full prompt bytes | ${item.metrics.promptBytes.baseline} | ${item.metrics.promptBytes.candidate} | ${item.metrics.promptBytes.delta} | ${item.metrics.promptBytes.reductionPercent.toFixed(1)}% |\n| Estimated tokens (approx) | ${item.metrics.estimatedTokensApprox.baseline} | ${item.metrics.estimatedTokensApprox.candidate} | ${item.metrics.estimatedTokensApprox.delta} | ${item.metrics.estimatedTokensApprox.reductionPercent.toFixed(1)}% |\n| Required records lost | 0 | ${item.regressions.requiredCharactersLost} | ${item.regressions.requiredCharactersLost} | — |\n| Required records mutated | 0 | ${item.regressions.requiredCharactersMutated} | ${item.regressions.requiredCharactersMutated} | — |\n\nStructural regressions: **${item.totalRegressions}**.`).join('\n\n');
  const report = `# Phase 1A — Owned-Only Character Projection Experiment\n\nCandidate metadata: \`phase-1a\`, character-record projection only, no field pruning, no task-specific filtering, and not the production default. Baseline artifacts remain under \`tests/ai-evals/baselines/\`.\n\n## Standard Cases\n\n| Case | Base Chars | Candidate Chars | Row Reduction | Base Account B | Candidate Account B | Account Reduction | Base Prompt B | Candidate Prompt B | Prompt Reduction | Base Tokens* | Candidate Tokens* | Token Reduction | Regressions |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n${rows(standard)}\n\n${aggregateLines('Standard Aggregate', artifact.standardAggregate)}\n\n## Stress Cases\n\n| Case | Base Chars | Candidate Chars | Row Reduction | Base Account B | Candidate Account B | Account Reduction | Base Prompt B | Candidate Prompt B | Prompt Reduction | Base Tokens* | Candidate Tokens* | Token Reduction | Regressions |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n${rows(stress)}\n\n${aggregateLines('Stress Aggregate', artifact.stressAggregate)}\n\n## Production-Scale Details\n\n${stressDetails}\n\n## Structural Acceptance Gate\n\n| Counter | Total |\n| --- | ---: |\n${counterKeys.map((key) => `| ${key} | ${totalCounter(key)} |`).join('\n')}\n\nAll structural regression counters must remain zero. Result: **${comparisons.every((item) => item.totalRegressions === 0) ? 'PASS' : 'FAIL'}**.\n\n\* Token values are \`ceil(UTF-8 prompt bytes / 4)\`, not provider tokenizer counts.\n\n## Production Status\n\nEvaluation-only. The production full export and prompt builder remain unchanged.\n`;
  writeFileSync(join(phase1aDir, 'report.md'), report);
  console.log(`Generated ${comparisons.length} Phase 1A candidate prompts and comparisons in ${phase1aDir}.`);
  if (comparisons.some((item) => item.totalRegressions !== 0)) throw new Error('Phase 1A structural acceptance gate failed.');
}

function buildPhase2Comparison(evalCase: EvalCase) {
  const baseline = evaluationFixtures[evalCase.fixture];
  const phase1Account = buildPhase1aCandidate(evalCase, baseline);
  const baselinePrompt = buildEvaluationPrompt(evalCase, baseline);
  const phase1Prompt = buildPhase1aCandidatePrompt(evalCase, baseline);
  const phase2Prompt = buildPhase2CandidatePrompt(evalCase, baseline);
  const structural = summarizeStructuralRegressions(baseline, buildPhase2Candidate(evalCase, baseline), evalCase.expectedInvariants.projectionPolicy);
  const contract = validateGeneratedTaskContract(phase2Prompt, evalCase);
  return {
    caseId: evalCase.id,
    taskType: evalCase.taskType,
    taskMode: evalCase.taskMode,
    fixture: evalCase.fixture,
    contractVersion: AI_TASKS[evalCase.taskMode].responseContract.id,
    projectionPolicy: evalCase.expectedInvariants.projectionPolicy ?? null,
    accountBytes: utf8Bytes(JSON.stringify(phase1Account)),
    characterRecords: phase1Account.characters?.length ?? 0,
    promptBytes: { baseline: utf8Bytes(baselinePrompt), phase1a: utf8Bytes(phase1Prompt), phase2: utf8Bytes(phase2Prompt), phase2DeltaFromPhase1a: utf8Bytes(phase2Prompt) - utf8Bytes(phase1Prompt) },
    estimatedTokensApprox: { baseline: estimateTokensApprox(baselinePrompt), phase1a: estimateTokensApprox(phase1Prompt), phase2: estimateTokensApprox(phase2Prompt), phase2DeltaFromPhase1a: estimateTokensApprox(phase2Prompt) - estimateTokensApprox(phase1Prompt) },
    contractValidation: contract,
    regressions: structural.counters,
    totalRegressions: structural.total
  };
}

function writePhase2Candidate() {
  mkdirSync(phase2GeneratedDir, { recursive: true });
  const comparisons = evaluationCases.map((evalCase) => {
    const baseline = evaluationFixtures[evalCase.fixture];
    writeFileSync(join(phase2GeneratedDir, `${evalCase.id}.md`), buildPhase2CandidatePrompt(evalCase, baseline));
    return buildPhase2Comparison(evalCase);
  });
  const standard = comparisons.filter((item) => item.fixture !== 'production-scale-account');
  const stress = comparisons.filter((item) => item.fixture === 'production-scale-account');
  const aggregate = (rows: typeof comparisons) => ({
    baselinePromptBytesAverage: average(rows.map((item) => item.promptBytes.baseline)),
    phase1aPromptBytesAverage: average(rows.map((item) => item.promptBytes.phase1a)),
    phase2PromptBytesAverage: average(rows.map((item) => item.promptBytes.phase2)),
    phase2PromptDeltaFromPhase1aAverage: average(rows.map((item) => item.promptBytes.phase2DeltaFromPhase1a)),
    baselineEstimatedTokensApproxAverage: average(rows.map((item) => item.estimatedTokensApprox.baseline)),
    phase1aEstimatedTokensApproxAverage: average(rows.map((item) => item.estimatedTokensApprox.phase1a)),
    phase2EstimatedTokensApproxAverage: average(rows.map((item) => item.estimatedTokensApprox.phase2)),
    phase2TokenDeltaFromPhase1aAverage: average(rows.map((item) => item.estimatedTokensApprox.phase2DeltaFromPhase1a))
  });
  const modeMatrix = AI_TASK_MODES.map((mode) => {
    const rows = comparisons.filter((item) => item.taskMode === mode);
    return {
      mode,
      cases: rows.length,
      contractVersion: AI_TASKS[mode].responseContract.id,
      projectionPolicy: AI_TASKS[mode].projectionPolicy,
      requiredContractFailures: rows.filter((item) => !item.contractValidation.modeMatches || item.contractValidation.missingRequiredSections.length > 0).length,
      irrelevantForcedSections: rows.reduce((sum, item) => sum + item.contractValidation.presentForbiddenMarkers.length, 0)
    };
  });
  const artifact = { metadata: PHASE_2_CANDIDATE_METADATA, standardAggregate: aggregate(standard), stressAggregate: aggregate(stress), modeMatrix, comparisons };
  writeFileSync(join(phase2Dir, 'metadata.json'), `${JSON.stringify(PHASE_2_CANDIDATE_METADATA, null, 2)}\n`);
  writeFileSync(join(phase2Dir, 'comparisons.json'), `${JSON.stringify(artifact, null, 2)}\n`);

  const rows = (items: typeof comparisons) => items.map((item) => `| ${item.caseId} | ${item.taskMode} | ${item.promptBytes.baseline} | ${item.promptBytes.phase1a} | ${item.promptBytes.phase2} | ${item.promptBytes.phase2DeltaFromPhase1a} | ${item.estimatedTokensApprox.phase1a} | ${item.estimatedTokensApprox.phase2} | ${item.estimatedTokensApprox.phase2DeltaFromPhase1a} | ${item.totalRegressions} |`).join('\n');
  const aggregateTable = (title: string, value: ReturnType<typeof aggregate>) => `### ${title}\n\n| Metric | Baseline | Phase 1A | Phase 2 | Phase 2 vs 1A |\n| --- | ---: | ---: | ---: | ---: |\n| Average prompt bytes | ${value.baselinePromptBytesAverage} | ${value.phase1aPromptBytesAverage} | ${value.phase2PromptBytesAverage} | ${value.phase2PromptDeltaFromPhase1aAverage} |\n| Average estimated tokens* | ${value.baselineEstimatedTokensApproxAverage} | ${value.phase1aEstimatedTokensApproxAverage} | ${value.phase2EstimatedTokensApproxAverage} | ${value.phase2TokenDeltaFromPhase1aAverage} |`;
  const counterKeys = Object.keys(comparisons[0].regressions) as Array<keyof typeof comparisons[number]['regressions']>;
  const missingContracts = comparisons.reduce((sum, item) => sum + item.contractValidation.missingRequiredSections.length + (item.contractValidation.modeMatches ? 0 : 1), 0);
  const forcedSections = comparisons.reduce((sum, item) => sum + item.contractValidation.presentForbiddenMarkers.length, 0);
  const totalRegressions = comparisons.reduce((sum, item) => sum + item.totalRegressions, 0);
  const syntheticFailures = Object.entries(taskSyntheticExpectations).filter(([filename, expected]) => evaluateTaskAdherence(readFileSync(join(root, 'synthetic-contract-responses', filename), 'utf8'), expected.mode).status !== expected.status).length;
  const report = `# Phase 2 — Task-Specific AI Modes & Response Contracts\n\nEvaluation-only candidate: Phase 1A character projection plus a versioned task-specific response contract. Production prompt generation remains unchanged.\n\n## Mode Matrix\n\n| Mode | Cases | Contract Version | Character Policy | Required Contract Failures | Irrelevant Forced Sections | Result |\n| --- | ---: | --- | --- | ---: | ---: | --- |\n${modeMatrix.map((item) => `| ${item.mode} | ${item.cases} | ${item.contractVersion} | owned=${AI_TASKS[item.mode].projectionPolicy.character?.owned}, unowned=${AI_TASKS[item.mode].projectionPolicy.character?.unowned} | ${item.requiredContractFailures} | ${item.irrelevantForcedSections} | ${item.requiredContractFailures + item.irrelevantForcedSections === 0 ? 'PASS' : 'FAIL'} |`).join('\n')}\n\n## Standard Cases\n\n| Case | Mode | Baseline B | Phase 1A B | Phase 2 B | Phase 2 Delta | Phase 1A Tokens* | Phase 2 Tokens* | Token Delta | Regressions |\n| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n${rows(standard)}\n\n${aggregateTable('Standard Aggregate', artifact.standardAggregate)}\n\n## Stress Cases\n\n| Case | Mode | Baseline B | Phase 1A B | Phase 2 B | Phase 2 Delta | Phase 1A Tokens* | Phase 2 Tokens* | Token Delta | Regressions |\n| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n${rows(stress)}\n\n${aggregateTable('Stress Aggregate', artifact.stressAggregate)}\n\nPhase 2 prompt-size deltas measure response-contract changes only. They are not presented as a compression result.\n\n## Contract Validation\n\n- Missing required response contracts or sections: ${missingContracts}\n- Irrelevant forced sections: ${forcedSections}\n- Mode mapping failures: ${comparisons.filter((item) => !item.contractValidation.modeMatches).length}\n- Task-adherence synthetic failures: ${syntheticFailures}\n\n## Structural Integrity\n\n| Regression Counter | Total |\n| --- | ---: |\n${counterKeys.map((key) => `| ${key} | ${comparisons.reduce((sum, item) => sum + item.regressions[key], 0)} |`).join('\n')}\n\nTotal structural regressions: **${totalRegressions}**.\n\n*Token values are 'ceil(UTF-8 prompt bytes / 4)', not provider tokenizer counts.\n\n## Production Status\n\nEvaluation-only. Neither Phase 1A projection nor Phase 2 contracts are the production default.\n`;
  writeFileSync(join(phase2Dir, 'report.md'), report);
  console.log(`Generated ${comparisons.length} Phase 2 prompts and comparisons in ${phase2Dir}.`);
  if (missingContracts + forcedSections + syntheticFailures + totalRegressions > 0) throw new Error('Phase 2 acceptance gate failed.');
}

function buildPhase3Comparison(evalCase: EvalCase) {
  const baseline = evaluationFixtures[evalCase.fixture];
  const phase2Account = buildPhase2Candidate(evalCase, baseline);
  const candidate = buildPhase3Candidate(evalCase, baseline);
  const phase2Prompt = buildPhase2CandidatePrompt(evalCase, baseline);
  const phase3Prompt = buildPhase3CandidatePrompt(evalCase, baseline);
  const summaryJson = serializeDerivedSummary(candidate.derivedSummary);
  const summaryErrors = validatePhase3Candidate(evalCase, baseline);
  const secondSummaryJson = serializeDerivedSummary(buildPhase3Candidate(evalCase, baseline).derivedSummary);
  const rawAccountBytes = utf8Bytes(serializeAccountExport(candidate.rawAccount));
  const contract = validateGeneratedTaskContract(phase3Prompt, evalCase);
  const structural = summarizeStructuralRegressions(baseline, candidate.rawAccount, evalCase.expectedInvariants.projectionPolicy);
  return {
    caseId: evalCase.id,
    taskMode: evalCase.taskMode,
    fixture: evalCase.fixture,
    responseContract: AI_TASKS[evalCase.taskMode].responseContract.id,
    summaryPolicy: AI_TASKS[evalCase.taskMode].summaryPolicy.id,
    includedSummaryAreas: candidate.derivedSummary.included_areas,
    metrics: {
      phase2PromptBytes: utf8Bytes(phase2Prompt),
      phase3PromptBytes: utf8Bytes(phase3Prompt),
      promptDeltaBytes: utf8Bytes(phase3Prompt) - utf8Bytes(phase2Prompt),
      summaryBytes: utf8Bytes(summaryJson),
      summaryFieldCount: countSummaryLeafFields(candidate.derivedSummary),
      rawAccountBytes,
      summaryRawRatioPercent: rawAccountBytes === 0 ? 0 : (utf8Bytes(summaryJson) / rawAccountBytes) * 100,
      phase2EstimatedTokensApprox: estimateTokensApprox(phase2Prompt),
      phase3EstimatedTokensApprox: estimateTokensApprox(phase3Prompt),
      estimatedTokenDeltaApprox: estimateTokensApprox(phase3Prompt) - estimateTokensApprox(phase2Prompt)
    },
    rawRecordsMutated: serializeAccountExport(candidate.rawAccount) === serializeAccountExport(phase2Account) ? 0 : 1,
    summaryInconsistencies: summaryErrors.length,
    summaryDeterminismFailures: summaryJson === secondSummaryJson ? 0 : 1,
    contractFailures: contract.missingRequiredSections.length + contract.presentForbiddenMarkers.length + (contract.modeMatches ? 0 : 1),
    structuralRegressions: structural.counters,
    totalStructuralRegressions: structural.total,
    summary: candidate.derivedSummary
  };
}

function writePhase3Candidate() {
  mkdirSync(phase3GeneratedDir, { recursive: true });
  const comparisons = evaluationCases.map((evalCase) => {
    const baseline = evaluationFixtures[evalCase.fixture];
    writeFileSync(join(phase3GeneratedDir, `${evalCase.id}.md`), buildPhase3CandidatePrompt(evalCase, baseline));
    return buildPhase3Comparison(evalCase);
  });
  const standard = comparisons.filter((item) => item.fixture !== 'production-scale-account');
  const stress = comparisons.filter((item) => item.fixture === 'production-scale-account');
  const aggregate = (rows: typeof comparisons) => ({
    phase2PromptBytesAverage: average(rows.map((item) => item.metrics.phase2PromptBytes)),
    phase3PromptBytesAverage: average(rows.map((item) => item.metrics.phase3PromptBytes)),
    promptDeltaBytesAverage: average(rows.map((item) => item.metrics.promptDeltaBytes)),
    summaryBytesAverage: average(rows.map((item) => item.metrics.summaryBytes)),
    summaryFieldCountAverage: average(rows.map((item) => item.metrics.summaryFieldCount)),
    summaryRawRatioPercentAverage: averageNumber(rows.map((item) => item.metrics.summaryRawRatioPercent)),
    estimatedTokenDeltaApproxAverage: average(rows.map((item) => item.metrics.estimatedTokenDeltaApprox))
  });
  const artifact = {
    metadata: PHASE_3_CANDIDATE_METADATA,
    summaryCoverage: SUMMARY_AREAS,
    standardAggregate: aggregate(standard),
    stressAggregate: aggregate(stress),
    comparisons
  };
  writeFileSync(join(phase3Dir, 'metadata.json'), `${JSON.stringify(PHASE_3_CANDIDATE_METADATA, null, 2)}\n`);
  writeFileSync(join(phase3Dir, 'comparisons.json'), `${JSON.stringify(artifact, null, 2)}\n`);

  const rows = (items: typeof comparisons) => items.map((item) => `| ${item.caseId} | ${item.taskMode} | ${item.metrics.phase2PromptBytes} | ${item.metrics.phase3PromptBytes} | ${item.metrics.promptDeltaBytes} | ${item.metrics.summaryBytes} | ${item.metrics.summaryFieldCount} | ${item.metrics.estimatedTokenDeltaApprox} | ${item.metrics.summaryRawRatioPercent.toFixed(2)}% |`).join('\n');
  const aggregateRows = (label: string, value: ReturnType<typeof aggregate>) => `| ${label} | ${value.phase2PromptBytesAverage} | ${value.phase3PromptBytesAverage} | ${value.promptDeltaBytesAverage} | ${value.summaryBytesAverage} | ${value.summaryFieldCountAverage} | ${value.estimatedTokenDeltaApproxAverage} | ${value.summaryRawRatioPercentAverage.toFixed(2)}% |`;
  const rawRecordsMutated = comparisons.reduce((sum, item) => sum + item.rawRecordsMutated, 0);
  const summaryInconsistencies = comparisons.reduce((sum, item) => sum + item.summaryInconsistencies, 0);
  const summaryDeterminismFailures = comparisons.reduce((sum, item) => sum + item.summaryDeterminismFailures, 0);
  const contractFailures = comparisons.reduce((sum, item) => sum + item.contractFailures, 0);
  const totalStructuralRegressions = comparisons.reduce((sum, item) => sum + item.totalStructuralRegressions, 0);
  const stressAssessment = comparisons.find((item) => item.caseId === 'stress-account-assessment-001')!;
  const stressSummary = stressAssessment.summary;
  const report = [
    '# Phase 3 — Deterministic Account Summaries + Raw Relevant Records',
    '',
    'Evaluation-only candidate: Phase 1A raw projection + Phase 2 task contract + deterministic summary-v1. Raw candidate records remain authoritative and byte-equivalent to Phase 2.',
    '',
    '## Summary Coverage',
    '',
    '| Summary Area | Implemented | Deterministically Verified |',
    '| --- | --- | --- |',
    ...SUMMARY_AREAS.map((area) => `| ${area} | Yes | Yes |`),
    '',
    '## Prompt Impact',
    '',
    '| Case Group | Phase 2 Prompt B | Phase 3 Prompt B | Delta B | Summary B | Summary Fields | Token Delta* | Summary / Raw |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    aggregateRows('Standard average', artifact.standardAggregate),
    aggregateRows('Stress average', artifact.stressAggregate),
    '',
    '### Per Case',
    '',
    '| Case | Mode | Phase 2 B | Phase 3 B | Delta B | Summary B | Summary Fields | Token Delta* | Summary / Raw |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    rows(comparisons),
    '',
    'Phase 3 adds deterministic orientation; these byte and token deltas are overhead measurements, not a compression or behavioral-quality claim.',
    '',
    '## Production-Scale Account Assessment Example',
    '',
    `- Owned characters: ${(stressSummary.ownership as any).characters}`,
    `- Owned characters by element: ${JSON.stringify((stressSummary.characters as any).owned_by_element)}`,
    `- Owned weapon registry entries / copies: ${(stressSummary.weapons as any).owned_registry_entries} / ${(stressSummary.weapons as any).owned_copies}`,
    `- Owned summon registry entries / copies: ${(stressSummary.summons as any).owned_registry_entries} / ${(stressSummary.summons as any).owned_copies}`,
    `- Grids / teams: ${(stressSummary.grids as any).total} / ${(stressSummary.teams as any).total}`,
    `- Eternals obtained/tracked: ${(stressSummary.eternals as any).obtained}/${(stressSummary.eternals as any).tracked}`,
    `- Evokers obtained/tracked: ${(stressSummary.evokers as any).obtained}/${(stressSummary.evokers as any).tracked}`,
    `- Owned character level nonzero/zero/null/missing: ${JSON.stringify((stressSummary.progression_tracking as any).owned_character_level)}`,
    `- Readiness source/status: ${(stressSummary.readiness as any).source} / ${(stressSummary.readiness as any).overall_status}`,
    '',
    '## Integrity',
    '',
    `- Raw records mutated: ${rawRecordsMutated}`,
    `- Summary inconsistencies: ${summaryInconsistencies}`,
    `- Summary determinism failures: ${summaryDeterminismFailures}`,
    `- Previous structural regressions: ${totalStructuralRegressions}`,
    `- Task-contract regressions: ${contractFailures}`,
    '',
    `*Token values use ceil(UTF-8 prompt bytes / 4), not a provider tokenizer.`,
    '',
    '## Production Status',
    '',
    'Evaluation-only. Phase 3 does not change the production prompt, export, UI, D1 schema, or runtime behavior.',
    ''
  ].join('\n');
  writeFileSync(join(phase3Dir, 'report.md'), report);
  console.log(`Generated ${comparisons.length} Phase 3 prompts and comparisons in ${phase3Dir}.`);
  if (rawRecordsMutated + summaryInconsistencies + summaryDeterminismFailures + contractFailures + totalStructuralRegressions > 0) throw new Error('Phase 3 acceptance gate failed.');
}

function writeFieldSemanticsAudit() {
  mkdirSync(phase4aDir, { recursive: true });
  const audit = buildFieldSemanticsAudit();
  const errors = validateFieldSemanticsAudit(audit);
  if (errors.length > 0) throw new Error(`Phase 4A validation failed:\n${errors.join('\n')}`);
  writeFileSync(join(phase4aDir, 'metadata.json'), `${JSON.stringify(audit.metadata, null, 2)}\n`);
  writeFileSync(join(phase4aDir, 'field-inventory.json'), `${JSON.stringify(audit.inventory, null, 2)}\n`);
  writeFileSync(join(phase4aDir, 'field-semantics.json'), `${JSON.stringify(audit.contract, null, 2)}\n`);
  writeFileSync(join(phase4aDir, 'frequency-analysis.json'), `${JSON.stringify(audit.stress, null, 2)}\n`);
  writeFileSync(join(phase4aDir, 'authority-analysis.json'), `${JSON.stringify(audit.authority, null, 2)}\n`);
  writeFileSync(join(phase4aDir, 'report.md'), renderFieldSemanticsReport(audit));
  console.log(`PASS: ${audit.coverage.classified} exported paths classified; ${audit.coverage.omissionSafe} proven omission-safe; ${audit.coverage.unclassified} unclassified.`);
  console.log(`Wrote Phase 4A field-semantics artifacts to ${phase4aDir}.`);
}

function buildPhase4bComparison(evalCase: EvalCase) {
  const baseline = evaluationFixtures[evalCase.fixture];
  const phase3Prompt = buildPhase3CandidatePrompt(evalCase, baseline);
  const phase4bPrompt = buildPhase4bCandidatePrompt(evalCase, baseline);
  const validation = validatePhase4bCandidate(evalCase, baseline);
  const candidate = validation.candidate;
  const denseRaw = serializeAccountExport(candidate.phase3RawAccount);
  const sparseRaw = serializeAccountExport(candidate.sparseRawAccount);
  const denseRawBytes = utf8Bytes(denseRaw);
  const sparseRawBytes = utf8Bytes(sparseRaw);
  const grossOmittedBytes = denseRawBytes - sparseRawBytes;
  const auditedOmittedBytes = candidate.omissions.reduce((sum, omission) => sum + omission.bytesRemoved, 0);
  const semanticsInstructionBytes = utf8Bytes(`${SPARSE_SEMANTICS_TEXT}\n\n`);
  const otherFramingOverheadBytes = utf8Bytes(phase4bPrompt) - utf8Bytes(phase3Prompt) + grossOmittedBytes - semanticsInstructionBytes;
  const taskContract = validateGeneratedTaskContract(phase4bPrompt, evalCase);
  const counters = {
    ...validation.counters,
    omissionAuditFailures: auditedOmittedBytes === grossOmittedBytes && candidate.omissions.length === candidate.eligibleOmissions ? 0 : 1,
    taskContractRegressions: taskContract.missingRequiredSections.length + taskContract.presentForbiddenMarkers.length + (taskContract.modeMatches ? 0 : 1)
  };
  return {
    caseId: evalCase.id,
    fixture: evalCase.fixture,
    taskMode: evalCase.taskMode,
    responseContract: AI_TASKS[evalCase.taskMode].responseContract.id,
    metrics: {
      characterRecords: candidate.sparseRawAccount.characters?.length ?? 0,
      phase3RawBytes: denseRawBytes,
      phase4bSparseRawBytes: sparseRawBytes,
      grossOmittedBytes,
      phase3SummaryBytes: utf8Bytes(serializeDerivedSummary(candidate.derivedSummary)),
      phase4bSummaryBytes: utf8Bytes(serializeDerivedSummary(candidate.derivedSummary)),
      phase3PromptBytes: utf8Bytes(phase3Prompt),
      phase4bPromptBytes: utf8Bytes(phase4bPrompt),
      netPromptBytesSaved: utf8Bytes(phase3Prompt) - utf8Bytes(phase4bPrompt),
      netPromptReductionPercent: ((utf8Bytes(phase3Prompt) - utf8Bytes(phase4bPrompt)) / utf8Bytes(phase3Prompt)) * 100,
      phase3EstimatedTokensApprox: estimateTokensApprox(phase3Prompt),
      phase4bEstimatedTokensApprox: estimateTokensApprox(phase4bPrompt),
      estimatedTokensSavedApprox: estimateTokensApprox(phase3Prompt) - estimateTokensApprox(phase4bPrompt),
      semanticsInstructionBytes,
      otherFramingOverheadBytes
    },
    omissions: {
      eligible: candidate.eligibleOmissions,
      actual: candidate.omissions.length,
      missed: candidate.eligibleOmissionsMissed,
      auditedOmittedBytes,
      byField: Object.values(candidate.omissions.reduce((groups, omission) => {
        const row = groups[omission.path] ?? { path: omission.path, predicate: omission.semanticPredicate.split(' -> ')[0], omissions: 0, bytesRemoved: 0 };
        row.omissions++;
        row.bytesRemoved += omission.bytesRemoved;
        groups[omission.path] = row;
        return groups;
      }, {} as Record<string, { path: string; predicate: string; omissions: number; bytesRemoved: number }>)).sort((left, right) => left.path.localeCompare(right.path))
    },
    counters,
    totalRegressions: Object.values(counters).reduce((sum, value) => sum + value, 0),
    structuralRegressions: validation.structural.counters,
    omissionAudit: candidate.omissions
  };
}

function writePhase4bCandidate() {
  mkdirSync(phase4bGeneratedDir, { recursive: true });
  const comparisons = evaluationCases.map((evalCase) => {
    const baseline = evaluationFixtures[evalCase.fixture];
    writeFileSync(join(phase4bGeneratedDir, `${evalCase.id}.md`), buildPhase4bCandidatePrompt(evalCase, baseline));
    return buildPhase4bComparison(evalCase);
  });
  const standard = comparisons.filter((row) => row.fixture !== 'production-scale-account');
  const stress = comparisons.filter((row) => row.fixture === 'production-scale-account');
  const aggregate = (rows: typeof comparisons) => ({
    cases: rows.length,
    averageRawBytesSaved: average(rows.map((row) => row.metrics.grossOmittedBytes)),
    averagePromptBytesSaved: average(rows.map((row) => row.metrics.netPromptBytesSaved)),
    averageEstimatedTokensSavedApprox: average(rows.map((row) => row.metrics.estimatedTokensSavedApprox)),
    averageOmissions: average(rows.map((row) => row.omissions.actual)),
    minimumPromptReductionPercent: Math.min(...rows.map((row) => row.metrics.netPromptReductionPercent)),
    maximumPromptReductionPercent: Math.max(...rows.map((row) => row.metrics.netPromptReductionPercent))
  });
  const allAudit = comparisons.flatMap((row) => row.omissionAudit.map((omission) => ({ caseId: row.caseId, ...omission })));
  const measuredByField = allAudit.reduce((groups, omission) => {
    const row = groups[omission.path] ?? { path: omission.path, omissions: 0, bytesRemoved: 0 };
    row.omissions++;
    row.bytesRemoved += omission.bytesRemoved;
    groups[omission.path] = row;
    return groups;
  }, {} as Record<string, { path: string; omissions: number; bytesRemoved: number }>);
  const perField = buildFieldSemanticsV1OmissionContract().fields.map((field) => measuredByField[field.path] ?? { path: field.path, omissions: 0, bytesRemoved: 0 }).sort((left, right) => left.path.localeCompare(right.path));
  const artifact = { metadata: PHASE_4B_CANDIDATE_METADATA, standardAggregate: aggregate(standard), stressAggregate: aggregate(stress), comparisons };
  writeFileSync(join(phase4bDir, 'metadata.json'), `${JSON.stringify(PHASE_4B_CANDIDATE_METADATA, null, 2)}\n`);
  writeFileSync(join(phase4bDir, 'comparisons.json'), `${JSON.stringify(artifact, null, 2)}\n`);
  writeFileSync(join(phase4bDir, 'omissions.json'), `${JSON.stringify(allAudit, null, 2)}\n`);

  const groupRow = (label: string, value: ReturnType<typeof aggregate>) => `| ${label} | ${value.cases} | ${value.averageRawBytesSaved} | ${value.averagePromptBytesSaved} | ${value.averageEstimatedTokensSavedApprox} | ${value.averageOmissions} | ${value.minimumPromptReductionPercent.toFixed(2)}–${value.maximumPromptReductionPercent.toFixed(2)}% |`;
  const stressRows = stress.map((row) => `| ${row.caseId} | ${row.metrics.phase3RawBytes} | ${row.metrics.phase4bSparseRawBytes} | ${row.metrics.grossOmittedBytes} | ${row.metrics.phase3PromptBytes} | ${row.metrics.phase4bPromptBytes} | ${row.metrics.netPromptBytesSaved} | ${row.metrics.phase3EstimatedTokensApprox} | ${row.metrics.phase4bEstimatedTokensApprox} | ${row.omissions.actual} | ${row.totalRegressions} |`).join('\n');
  const stressAssessment = comparisons.find((row) => row.caseId === 'stress-account-assessment-001')!;
  const counterKeys = Object.keys(stressAssessment.counters) as Array<keyof typeof stressAssessment.counters>;
  const totalCounter = (key: typeof counterKeys[number]) => comparisons.reduce((sum, row) => sum + row.counters[key], 0);
  const report = `# Phase 4B — Narrow Sparse Export Using Proven-Safe Field Omissions

## Implementation

Evaluation-only composition of Phase 1A projection, Phase 2 response contracts, unchanged Phase 3 \`summary-v1\`, and a path/value-aware sparse transform driven solely by \`field-semantics-v1\`. Generic falsy pruning, field renaming, structural flattening, and production activation are disabled.

## Allowlist Applied

- Contract: \`field-semantics-v1\`
- Safe predicates: 10
- Preserve-by-default for unknown paths: Yes

## Actual Savings

| Group | Cases | Avg Raw B Saved | Avg Prompt B Saved | Avg Tokens Saved* | Avg Omissions | Prompt Reduction Range |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
${groupRow('Standard', artifact.standardAggregate)}
${groupRow('Stress', artifact.stressAggregate)}

### Stress Cases

| Case | Phase 3 Raw B | Phase 4B Raw B | Gross B | Phase 3 Prompt B | Phase 4B Prompt B | Net B | Phase 3 Tokens* | Phase 4B Tokens* | Omissions | Regressions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${stressRows}

## Production-Scale Account Assessment

| Metric | Phase 3 | Phase 4B | Delta |
| --- | ---: | ---: | ---: |
| Character records | ${stressAssessment.metrics.characterRecords} | ${stressAssessment.metrics.characterRecords} | 0 |
| Raw account bytes | ${stressAssessment.metrics.phase3RawBytes} | ${stressAssessment.metrics.phase4bSparseRawBytes} | -${stressAssessment.metrics.grossOmittedBytes} |
| Summary bytes | ${stressAssessment.metrics.phase3SummaryBytes} | ${stressAssessment.metrics.phase4bSummaryBytes} | 0 |
| Full prompt bytes | ${stressAssessment.metrics.phase3PromptBytes} | ${stressAssessment.metrics.phase4bPromptBytes} | -${stressAssessment.metrics.netPromptBytesSaved} |
| Estimated tokens* | ${stressAssessment.metrics.phase3EstimatedTokensApprox} | ${stressAssessment.metrics.phase4bEstimatedTokensApprox} | -${stressAssessment.metrics.estimatedTokensSavedApprox} |
| Safe fields omitted | 0 | ${stressAssessment.omissions.actual} | +${stressAssessment.omissions.actual} |
| Unsafe fields omitted | 0 | ${stressAssessment.counters.unsafeFieldsOmitted} | ${stressAssessment.counters.unsafeFieldsOmitted} |

Historical prompt chain: Baseline 277,034 B → Phase 1A 85,994 B → Phase 2 85,644 B → Phase 3 91,073 B → Phase 4B ${stressAssessment.metrics.phase4bPromptBytes} B.

## Gross vs Net

- Gross raw/member bytes omitted: ${stressAssessment.metrics.grossOmittedBytes}
- Audited omission bytes: ${stressAssessment.omissions.auditedOmittedBytes}
- Sparse-semantics instruction overhead: ${stressAssessment.metrics.semanticsInstructionBytes}
- Other Phase 4B framing overhead: ${stressAssessment.metrics.otherFramingOverheadBytes}
- Net full-prompt savings: ${stressAssessment.metrics.netPromptBytesSaved} bytes (${stressAssessment.metrics.netPromptReductionPercent.toFixed(2)}%)

## Per-Field Contribution (All 18 Cases)

| Predicate Path | Omissions | Bytes Removed |
| --- | ---: | ---: |
${perField.map((row) => `| \`${row.path}\` | ${row.omissions} | ${row.bytesRemoved} |`).join('\n')}

## Semantic Integrity

| Counter | Total |
| --- | ---: |
${counterKeys.map((key) => `| ${key} | ${totalCounter(key)} |`).join('\n')}

All sparse and prior structural counters must remain zero. Result: **${comparisons.every((row) => row.totalRegressions === 0) ? 'PASS' : 'FAIL'}**.

## Prior Phase Integrity

Baseline, Phase 1A, Phase 2, and Phase 3 generation remain separate and unchanged. Phase 3 summaries are byte-identical; semantic rehydration is compared to the exact Phase 3 raw candidate before structural validation.

## Production Status

Evaluation-only. Phase 4B is not enabled in production and makes no runtime, UI, D1, migration, or deployment change.

* Token estimates use \`ceil(UTF-8 prompt bytes / 4)\`, not a provider tokenizer.
`;
  writeFileSync(join(phase4bDir, 'report.md'), report);
  console.log(`Generated ${comparisons.length} Phase 4B sparse candidates in ${phase4bDir}.`);
  if (comparisons.some((row) => row.totalRegressions !== 0)) throw new Error('Phase 4B semantic or structural acceptance gate failed.');
}

function writeTaskEvidenceAudit() {
  mkdirSync(phase5aDir, { recursive: true });
  const audit = buildTaskEvidenceAudit();
  const stress = audit.cases.filter((row) => row.caseId.startsWith('stress-'));
  const assessment = stress.find((row) => row.caseId === 'stress-account-assessment-001')!;
  const progression = stress.find((row) => row.caseId === 'stress-progression-review-003')!;
  const stressCase = evaluationCases.find((row) => row.id === 'stress-account-assessment-001')!;
  const stressFixture = evaluationFixtures[stressCase.fixture];
  const promptBytes = {
    baseline: utf8Bytes(buildEvaluationPrompt(stressCase, stressFixture)),
    phase1a: utf8Bytes(buildPhase1aCandidatePrompt(stressCase, stressFixture)),
    phase2: utf8Bytes(buildPhase2CandidatePrompt(stressCase, stressFixture)),
    phase3: utf8Bytes(buildPhase3CandidatePrompt(stressCase, stressFixture)),
    phase4b: utf8Bytes(buildPhase4bCandidatePrompt(stressCase, stressFixture))
  };
  const priorPromptChanges = JSON.stringify(promptBytes) === JSON.stringify(PRE_PHASE_5_STRESS_PROMPT_BYTES) ? 0 : 1;
  const allCounters = { ...audit.counters, priorPromptChanges };
  writeFileSync(join(phase5aDir, 'audit.json'), `${JSON.stringify({ ...audit, priorPromptBytes: promptBytes, counters: allCounters }, null, 2)}\n`);

  const labels: Record<string, string> = {
    raw_required: 'RAW',
    conditionally_required: 'COND',
    summary_sufficient_candidate: 'SUMMARY?',
    optional_candidate: 'OPTIONAL?',
    not_relevant: 'N/R',
    unknown_preserve: 'PRESERVE?'
  };
  const matrixColumns = [
    ['Account Assessment', getTaskEvidenceContract('account_assessment', 'current_account')],
    ['Team Build Current', getTaskEvidenceContract('team_build', 'current_owned_only')],
    ['Grid Review', getTaskEvidenceContract('grid_review', 'existing_build')],
    ['Progression Current', getTaskEvidenceContract('progression_review', 'current_account')],
    ['Progression Future', getTaskEvidenceContract('progression_review', 'future_acquisition')]
  ] as const;
  const matrixDatasets = ['profile', 'characters.owned', 'characters.unowned', 'characters.progression', 'weapons.grid_referenced', 'weapons.other_owned', 'summons.referenced', 'summons.other_owned', 'grids.target', 'grids.other', 'teams.target', 'teams.linked', 'teams.other', 'mc_configuration', 'eternals', 'evokers', 'readiness', 'derived_summary'] as const;
  const matrix = matrixDatasets.map((dataset) => `| \`${dataset}\` | ${matrixColumns.map(([, value]) => labels[value.datasets[dataset].requirement]).join(' | ')} |`).join('\n');
  const stressTables = stress.map((row) => `### ${row.caseId}\n\nPrompt ${row.promptBytes} B; raw ${row.rawBytes} B; summary ${row.summaryBytes} B; instructions/framing ${row.instructionsAndFramingBytes} B.\n\n| Section | Rows | Bytes | % Raw |\n| --- | ---: | ---: | ---: |\n${row.sections.map((section) => `| ${section.section} | ${section.rows} | ${section.bytes} | ${section.percentageOfRaw.toFixed(2)}% |`).join('\n')}\n\nReferences: ${row.dependencies.referenceCount}; dangling: ${row.dependencies.danglingCount}.`).join('\n\n');
  const dependencyTypes = ['team_character', 'team_linked_grid', 'grid_weapon', 'grid_summon'];
  const progressionUnownedOpportunity = progression.characterRegistry.exactUnownedRemovalOpportunityBytes;
  const gridReview = audit.cases.find((row) => row.caseId === 'fire-grid-review-001')!;
  const gridCharacterBytes = gridReview.sections.find((row) => row.section === 'characters')!.bytes;
  const report = `# Phase 5A — Task Evidence Dependency Audit

## Evidence Contract

- Version: \`${TASK_EVIDENCE_VERSION}\`
- Generated prompt cases: ${audit.generatedPromptCaseCount}
- Audit-only future-acquisition cases: ${audit.auditOnlyCaseCount}
- Dataset decisions per contract: ${EVIDENCE_DATASETS.length}
- Default for unknown evidence: \`unknown_preserve\`

This phase analyzes the unchanged Phase 4B payload. It does not generate a reduced task-evidence candidate.

## Mode / Scope Matrix

Legend: RAW = raw required; COND = conditionally required; SUMMARY? = summary-sufficient candidate; OPTIONAL? = optional candidate pending behavioral validation; N/R = outside scope; PRESERVE? = unknown, preserve.

| Evidence | Account Assessment | Team Build Current | Grid Review | Progression Current | Progression Future |
| --- | --- | --- | --- | --- | --- |
${matrix}

All ${TASK_EVIDENCE_CONTRACTS.length} mode/scope contracts classify all ${EVIDENCE_DATASETS.length} datasets with a reason. Case overrides are validated against the same dataset vocabulary.

## Dataset Dependency Graph

| Reference | Source | Target | Closure |
| --- | --- | --- | --- |
${dependencyTypes.map((type) => `| ${type} | ${type.startsWith('team_') ? 'team' : 'grid'} | ${type.endsWith('character') ? 'character' : type.endsWith('grid') ? 'grid' : type.endsWith('weapon') ? 'weapon' : 'summon'} | required |`).join('\n')}

All stress graphs resolve by stable IDs. Reference-closure failures: ${audit.counters.referenceClosureFailures}.

## Phase 4B Payload Composition

${stressTables}

The section bytes are exact top-level compact-JSON member attribution and sum to each raw payload, including framing. Summary and instruction/framing bytes are measured separately from raw data.

## Progression Review Finding

**Current-account progression does not require all 751 unowned raw character records under \`${TASK_EVIDENCE_VERSION}\`.** Exact owned variants, progression, inventories, builds, Eternal/Evoker trackers, and readiness remain raw-required. Unowned characters are \`optional_candidate\` because “What should I work on next?” asks for improvements to current account state and does not declare acquisition scope.

The audit-only future-acquisition request classifies unowned characters as \`raw_required\`, because exact variants form the acquisition candidate set and must remain labeled FUTURE. The production-scale current progression character section contains ${progression.characterRegistry.ownedRows} owned rows / ${progression.characterRegistry.ownedCharacterSectionBytes} bytes and ${progression.characterRegistry.unownedRows} unowned rows / ${progression.characterRegistry.unownedIncrementalSectionBytes} incremental bytes. Removing the unowned rows is a **THEORETICAL ONLY** raw opportunity of ${progressionUnownedOpportunity} bytes. No Phase 5B prompt was generated.

## Grid Review Finding

The reviewed grid, its canonical slots, referenced weapons, owned replacement weapons, and teams linked to the target grid remain required. The full raw character roster is \`optional_candidate\` unless character/team interaction is explicitly requested; unrelated teams and grids are also optional candidates. Off-element weapon and summon relevance remains \`unknown_preserve\` because the schema does not encode enough game-mechanics authority to remove it. The current small grid-review character section is ${gridCharacterBytes} bytes, a **THEORETICAL ONLY** upper bound rather than a proposed removal.

## Team Build Finding

Current-owned-only team building requires exact owned character variants, progression, target-element weapons, referenced builds, MC configuration, and summon evidence. Unowned character/weapon/summon registry rows are optional candidates. Off-element owned characters, weapons, and summons remain \`unknown_preserve\`; Phase 5A does not assume they are mechanically irrelevant. Unrelated saved grids and teams are optional candidates, while target and linked builds are raw-required through reference closure.

## Theoretical Projection Opportunities

| Candidate | Measured Bytes | Risk | Dependency Complexity | Recommendation |
| --- | ---: | --- | --- | --- |
| Unowned characters in current-account stress progression | ${progressionUnownedOpportunity} | Low/medium | Low; preserve referenced records | Highest-confidence Phase 5B experiment |
| Full character roster in slot-focused grid review | ${gridCharacterBytes} | Medium | Medium; retain linked-team character closure | Targeted fixture experiment only |
| Unrelated teams/grids in target build modes | Included in ${assessment.sections.find((row) => row.section === 'teams')!.bytes + assessment.sections.find((row) => row.section === 'grids')!.bytes} B combined stress sections | Medium | Medium; compute target/reference closure | Consider after progression experiment |
| Off-element owned entities | Not claimed | High | High; mechanics-dependent | Preserve |

These are structural/task-dependency candidates, not measured Phase 5B prompt savings and not behavioral-equivalence claims.

## Integrity

| Counter | Value |
| --- | ---: |
| Unclassified evidence dependencies | ${allCounters.unclassifiedEvidenceDependencies} |
| Invalid case evidence scopes | ${allCounters.invalidCaseEvidenceScopes} |
| Reference-closure failures | ${allCounters.referenceClosureFailures} |
| Nondeterministic byte attribution | ${allCounters.nondeterministicByteAttribution} |
| Prior prompt changes | ${allCounters.priorPromptChanges} |

Prior stress assessment prompt bytes: Baseline ${promptBytes.baseline}; Phase 1A ${promptBytes.phase1a}; Phase 2 ${promptBytes.phase2}; Phase 3 ${promptBytes.phase3}; Phase 4B ${promptBytes.phase4b}.

## Recommended Phase 5B Scope

Start with one narrow evaluation-only change: for \`progression_review/current_account\`, treat unowned character rows as optional while promoting any referenced rows through stable-ID closure. Keep \`progression_review/future_acquisition\` broad. Do not add element filtering or remove off-element owned evidence in that experiment.

## Production Status

Analysis/evaluation-only. Production prompts, exports, routes, D1 state, and earlier candidate artifacts are unchanged.
`;
  writeFileSync(join(phase5aDir, 'report.md'), report);
  console.log(`PASS: ${TASK_EVIDENCE_CONTRACTS.length} task-evidence contracts; ${audit.cases.length} Phase 4B cases audited; ${audit.counters.referenceClosureFailures} dangling references.`);
  console.log(`Wrote Phase 5A task-evidence artifacts to ${phase5aDir}.`);
  if (Object.values(allCounters).some((value) => value !== 0)) throw new Error(`Phase 5A evidence audit failed: ${JSON.stringify(allCounters)}.`);
}

function buildPhase5bComparison(evalCase: EvalCase) {
  const baseline = evaluationFixtures[evalCase.fixture];
  const validation = validatePhase5bCandidate(evalCase, baseline);
  const { candidate, metrics } = validation;
  const phase4bPrompt = buildPhase4bCandidatePrompt(evalCase, baseline);
  const phase5bPrompt = buildPhase5bCandidatePrompt(evalCase, baseline);
  const phase4bCharacters = candidate.phase4bSparseRawAccount.characters ?? [];
  const phase5bCharacters = candidate.projectedRawAccount.characters ?? [];
  const phase4bSections = attributeRawDatasetBytes(candidate.phase4bSparseRawAccount);
  const phase5bSections = attributeRawDatasetBytes(candidate.projectedRawAccount);
  const grossRawBytesRemoved = metrics.phase4bRawBytes - metrics.phase5bRawBytes;
  const netPromptBytesSaved = metrics.phase4bPromptBytes - metrics.phase5bPromptBytes;
  const taskEvidenceInstructionBytes = metrics.taskEvidenceInstructionBytes;
  return {
    caseId: evalCase.id,
    taskMode: evalCase.taskMode,
    evidenceScope: evalCase.evidenceScope,
    fixture: evalCase.fixture,
    applied: candidate.applied,
    promptChanged: phase4bPrompt !== phase5bPrompt,
    rawChanged: serializeAccountExport(candidate.phase4bSparseRawAccount) !== serializeAccountExport(candidate.projectedRawAccount),
    characters: {
      phase4b: phase4bCharacters.length,
      phase5b: phase5bCharacters.length,
      ownedPreserved: phase5bCharacters.filter((row: any) => row.is_owned === true).length,
      unownedPreserved: phase5bCharacters.filter((row: any) => row.is_owned !== true).length,
      unownedRemoved: candidate.optionalUnownedRemoved,
      referencePromotedUnownedPreserved: candidate.optionalUnownedPromoted
    },
    projectionAudit: {
      optionalUnownedDiscovered: candidate.optionalUnownedDiscovered,
      optionalRemoved: candidate.optionalUnownedRemoved,
      optionalPromoted: candidate.optionalUnownedPromoted,
      removals: candidate.removals,
      promotions: candidate.promotions
    },
    bytes: {
      phase4bRaw: metrics.phase4bRawBytes,
      phase5bRaw: metrics.phase5bRawBytes,
      grossRawBytesRemoved,
      phase4bPrompt: metrics.phase4bPromptBytes,
      phase5bPrompt: metrics.phase5bPromptBytes,
      netPromptBytesSaved,
      netPromptReductionPercent: metrics.phase4bPromptBytes === 0 ? 0 : netPromptBytesSaved / metrics.phase4bPromptBytes * 100,
      taskEvidenceInstructionBytes,
      otherFramingOverheadBytes: metrics.phase5bPromptBytes - (metrics.phase4bPromptBytes - grossRawBytesRemoved + taskEvidenceInstructionBytes),
      phase4bEstimatedTokensApprox: estimateTokensApprox(phase4bPrompt),
      phase5bEstimatedTokensApprox: estimateTokensApprox(phase5bPrompt),
      estimatedTokensSavedApprox: estimateTokensApprox(phase4bPrompt) - estimateTokensApprox(phase5bPrompt)
    },
    sections: phase4bSections.map((before) => {
      const after = phase5bSections.find((row) => row.section === before.section)!;
      return { section: before.section, phase4bBytes: before.bytes, phase5bBytes: after.bytes, deltaBytes: after.bytes - before.bytes, phase4bRows: before.rows, phase5bRows: after.rows };
    }),
    counters: validation.counters,
    totalRegressions: validation.totalRegressions
  };
}

function writePhase5bCandidate() {
  mkdirSync(phase5bGeneratedDir, { recursive: true });
  const comparisons = evaluationCases.map((evalCase) => {
    const baseline = evaluationFixtures[evalCase.fixture];
    writeFileSync(join(phase5bGeneratedDir, `${evalCase.id}.md`), buildPhase5bCandidatePrompt(evalCase, baseline));
    return buildPhase5bComparison(evalCase);
  });
  const affected = comparisons.filter((row) => row.applied);
  const changed = comparisons.filter((row) => row.promptChanged);
  const unrelatedChanged = comparisons.filter((row) => !row.applied && row.promptChanged);
  const futureBaseline = evaluationFixtures[FUTURE_ACQUISITION_AUDIT_CASE.fixture];
  const futureCandidate = buildPhase5bCandidate(FUTURE_ACQUISITION_AUDIT_CASE, futureBaseline);
  const futurePhase4bPrompt = buildPhase4bCandidatePrompt(FUTURE_ACQUISITION_AUDIT_CASE, futureBaseline);
  const futurePhase5bPrompt = buildPhase5bCandidatePrompt(FUTURE_ACQUISITION_AUDIT_CASE, futureBaseline);
  const futureNoOp = {
    caseId: FUTURE_ACQUISITION_AUDIT_CASE.id,
    characters: futureCandidate.projectedRawAccount.characters?.length ?? 0,
    unownedCharacters: futureCandidate.projectedRawAccount.characters?.filter((row: any) => row.is_owned !== true).length ?? 0,
    applied: futureCandidate.applied,
    phase4bRawBytes: utf8Bytes(serializeAccountExport(futureCandidate.phase4bSparseRawAccount)),
    phase5bRawBytes: utf8Bytes(serializeAccountExport(futureCandidate.projectedRawAccount)),
    phase4bPromptBytes: utf8Bytes(futurePhase4bPrompt),
    phase5bPromptBytes: utf8Bytes(futurePhase5bPrompt),
    rawChanged: serializeAccountExport(futureCandidate.phase4bSparseRawAccount) !== serializeAccountExport(futureCandidate.projectedRawAccount),
    promptChanged: futurePhase4bPrompt !== futurePhase5bPrompt
  };
  const stress = comparisons.find((row) => row.caseId === 'stress-progression-review-003')!;
  const accountAssessment = comparisons.find((row) => row.caseId === 'stress-account-assessment-001')!;
  const scopeCounters = {
    currentProgressionCasesChanged: changed.filter((row) => row.taskMode === 'progression_review' && row.evidenceScope === 'current_account').length,
    futureAcquisitionCasesChanged: futureNoOp.promptChanged || futureNoOp.rawChanged ? 1 : 0,
    unrelatedModesChanged: unrelatedChanged.length
  };
  const aggregateCounters = Object.fromEntries(Object.keys(stress.counters).map((key) => [key, comparisons.reduce((sum, row) => sum + row.counters[key as keyof typeof row.counters], 0)]));
  const artifact = { metadata: PHASE_5B_CANDIDATE_METADATA, scopeCounters, futureAcquisitionNoOp: futureNoOp, comparisons, aggregateCounters };
  writeFileSync(join(phase5bDir, 'metadata.json'), `${JSON.stringify(PHASE_5B_CANDIDATE_METADATA, null, 2)}\n`);
  writeFileSync(join(phase5bDir, 'comparisons.json'), `${JSON.stringify(artifact, null, 2)}\n`);
  writeFileSync(join(phase5bDir, 'projection-audit.json'), `${JSON.stringify(comparisons.flatMap((row) => [
    ...row.projectionAudit.removals.map((item) => ({ caseId: row.caseId, action: 'removed', ...item })),
    ...row.projectionAudit.promotions.map((item) => ({ caseId: row.caseId, action: 'promoted', ...item }))
  ]), null, 2)}\n`);

  const datasetRows = stress.sections.map((row) => `| ${row.section} | ${row.phase4bBytes} | ${row.phase5bBytes} | ${row.deltaBytes} |`).join('\n');
  const counterRows = Object.entries(aggregateCounters).map(([key, value]) => `| ${key} | ${value} |`).join('\n');
  const promotionRows = stress.projectionAudit.promotions.length === 0
    ? 'No production-scale unowned character required promotion; all included team references already target owned characters.'
    : stress.projectionAudit.promotions.map((row) => `- ${row.characterId} ${row.canonicalName}: ${row.reasons.join('; ')}`).join('\n');
  const affectedRows = affected.map((row) => `| ${row.caseId} | ${row.characters.phase4b} | ${row.characters.phase5b} | ${row.characters.ownedPreserved} | ${row.characters.unownedPreserved} | ${row.characters.unownedRemoved} | ${row.characters.referencePromotedUnownedPreserved} | ${row.bytes.phase4bPrompt} | ${row.bytes.phase5bPrompt} |`).join('\n');
  const report = `# Phase 5B — Current-Account Progression Evidence Projection

## Scope

Evaluation-only projection selected for exactly \`progression_review + current_account\`. Permission comes from \`${TASK_EVIDENCE_VERSION}\` where \`characters.unowned=optional_candidate\`. Unknown evidence and every other dataset preserve by default.

Projection order is Phase 4B sparse serialization followed by whole-record task-evidence projection. Surviving sparse records are not rewritten. Phase 3 \`summary-v1\` remains unchanged.

## Task-Evidence Contract

- Contract: \`${TASK_EVIDENCE_VERSION}\`
- Selected dataset: \`characters.unowned\`
- Reference closure: stable-ID team → character edges
- Authority visibility: exact Phase 4A conflict records are promoted
- Element filtering: disabled
- Other dataset projection: disabled

## Current Progression Result

| Metric | Phase 4B | Phase 5B | Delta |
| --- | ---: | ---: | ---: |
| Character records | ${stress.characters.phase4b} | ${stress.characters.phase5b} | -${stress.characters.unownedRemoved} |
| Owned characters | ${stress.characters.ownedPreserved} | ${stress.characters.ownedPreserved} | 0 |
| Unowned preserved | ${stress.characters.phase4b - stress.characters.ownedPreserved} | ${stress.characters.unownedPreserved} | -${stress.characters.unownedRemoved} |
| Raw bytes | ${stress.bytes.phase4bRaw} | ${stress.bytes.phase5bRaw} | -${stress.bytes.grossRawBytesRemoved} |
| Full prompt bytes | ${stress.bytes.phase4bPrompt} | ${stress.bytes.phase5bPrompt} | -${stress.bytes.netPromptBytesSaved} |
| Estimated tokens* | ${stress.bytes.phase4bEstimatedTokensApprox} | ${stress.bytes.phase5bEstimatedTokensApprox} | -${stress.bytes.estimatedTokensSavedApprox} |

Net prompt reduction: ${stress.bytes.netPromptReductionPercent.toFixed(2)}%. Phase 5B progression/account-assessment Phase 4B ratio: ${(stress.bytes.phase5bPrompt / accountAssessment.bytes.phase4bPrompt).toFixed(3)}.

### All Affected Cases

| Case | Phase 4B Chars | Phase 5B Chars | Owned | Unowned Kept | Unowned Removed | Promoted | Phase 4B Prompt | Phase 5B Prompt |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${affectedRows}

## Future Acquisition No-Op Result

Audit case \`${futureNoOp.caseId}\`: ${futureNoOp.characters} characters, ${futureNoOp.unownedCharacters} unowned; raw ${futureNoOp.phase4bRawBytes} → ${futureNoOp.phase5bRawBytes} bytes; prompt ${futureNoOp.phase4bPromptBytes} → ${futureNoOp.phase5bPromptBytes} bytes; projection applied=${futureNoOp.applied}; raw changed=${futureNoOp.rawChanged}; prompt changed=${futureNoOp.promptChanged}. The full acquisition registry remains available.

## Gross vs Net Savings

- Gross character-row/raw bytes removed: ${stress.bytes.grossRawBytesRemoved}
- Task-evidence instruction overhead: ${stress.bytes.taskEvidenceInstructionBytes}
- Other framing overhead: ${stress.bytes.otherFramingOverheadBytes}
- Net prompt savings: ${stress.bytes.netPromptBytesSaved} bytes (${stress.bytes.netPromptReductionPercent.toFixed(2)}%)

## Character Projection Audit

- Optional unowned discovered: ${stress.projectionAudit.optionalUnownedDiscovered}
- Optional removed: ${stress.projectionAudit.optionalRemoved}
- Optional promoted to required: ${stress.projectionAudit.optionalPromoted}
- Owned preserved: ${stress.characters.ownedPreserved}
- Surviving record mutations: ${stress.counters.survivingCharacterMutations}

## Reference Promotions

${promotionRows}

The sanitized Caim ownership/Evoker conflict is covered separately: the character row is promoted by stable team reference and exact authority-conflict visibility, while the Evoker tracker remains unchanged.

## Dataset Byte Attribution

| Section | Phase 4B | Phase 5B | Delta |
| --- | ---: | ---: | ---: |
${datasetRows}
| Summary | 4616 | 4616 | 0 |
| Instructions/framing | ${stress.bytes.phase4bPrompt - stress.bytes.phase4bRaw - 4616} | ${stress.bytes.phase5bPrompt - stress.bytes.phase5bRaw - 4616} | ${stress.bytes.taskEvidenceInstructionBytes} |
| Full prompt | ${stress.bytes.phase4bPrompt} | ${stress.bytes.phase5bPrompt} | -${stress.bytes.netPromptBytesSaved} |

Only the character raw section and the explicit task-evidence instruction change.

## Scope Validation

- Current progression cases changed: ${scopeCounters.currentProgressionCasesChanged} of ${affected.length}
- Future acquisition unintended changes: ${scopeCounters.futureAcquisitionCasesChanged}
- Unrelated-mode changes: ${scopeCounters.unrelatedModesChanged}

## Semantic / Structural Integrity

| Counter | Total |
| --- | ---: |
${counterRows}

All counters must be zero. Result: **${Object.values(aggregateCounters).every((value) => value === 0) && scopeCounters.futureAcquisitionCasesChanged === 0 && scopeCounters.unrelatedModesChanged === 0 ? 'PASS' : 'FAIL'}**.

## Prior Artifact Integrity

Baseline, Phase 1A, Phase 2, Phase 3, Phase 4B, and Phase 5A remain separately reproducible. Stress account assessment remains Baseline 277034 B → Phase 1A 85994 B → Phase 2 85644 B → Phase 3 91073 B → Phase 4B/Phase 5B 80463 B.

## Production Status

Evaluation-only. Production prompts, exports, routes, D1, migrations, and deployment behavior are unchanged.

* Token estimates use \`ceil(UTF-8 prompt bytes / 4)\`, not a provider tokenizer.
`;
  writeFileSync(join(phase5bDir, 'report.md'), report);
  console.log(`Generated ${comparisons.length} Phase 5B candidates; changed ${changed.length} current-progression prompts; future/unrelated changes ${scopeCounters.futureAcquisitionCasesChanged}/${scopeCounters.unrelatedModesChanged}.`);
  if (comparisons.some((row) => row.totalRegressions !== 0) || scopeCounters.futureAcquisitionCasesChanged !== 0 || scopeCounters.unrelatedModesChanged !== 0) throw new Error('Phase 5B acceptance gate failed.');
}

const mode = process.argv[2] ?? 'all';
if (!['generate', 'baseline', 'check', 'report', 'phase-1a', 'phase-2', 'phase-3', 'field-semantics', 'phase-4b', 'task-evidence', 'phase-5b', 'all'].includes(mode)) throw new Error(`Unknown mode: ${basename(mode)}`);
if (mode === 'generate' || mode === 'all') generatePrompts();
if (mode === 'baseline' || mode === 'all') writeBaseline();
if (mode === 'check' || mode === 'all') runChecks();
if (mode === 'report' || mode === 'all') writeReport();
if (mode === 'phase-1a' || mode === 'all') writePhase1aCandidate();
if (mode === 'phase-2' || mode === 'all') writePhase2Candidate();
if (mode === 'phase-3' || mode === 'all') writePhase3Candidate();
if (mode === 'field-semantics' || mode === 'all') writeFieldSemanticsAudit();
if (mode === 'phase-4b' || mode === 'all') writePhase4bCandidate();
if (mode === 'task-evidence' || mode === 'all') writeTaskEvidenceAudit();
if (mode === 'phase-5b' || mode === 'all') writePhase5bCandidate();
console.log(`AI evaluation ${mode} duration: ${(performance.now() - startedAt).toFixed(1)} ms.`);
