import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ExternalBwrapCodexRunner } from '../tests/ai-evals/behavioral/runner';
import type { BehavioralAnswer, BehavioralReview, BlindVariant } from '../tests/ai-evals/behavioral/types';
import { evaluationFixtures } from '../tests/ai-evals/fixtures/sanitized-accounts';
import { utf8Bytes } from '../tests/ai-evals/harness';
import { buildPhase5bCandidate, buildPhase5bCandidatePrompt, validatePhase5bCandidate } from '../tests/ai-evals/projections/phase-5b';
import {
  buildPhase6dBehavioralResults,
  buildPhase6dFreeze,
  buildPhase6dPromptPairs,
  PHASE_6D_HISTORICAL_HASHES,
  PHASE_6D_PROGRESSION_CASE_IDS,
  PHASE_6D_ROOT_CAUSE,
  type Phase6dMapping,
  validatePhase6dAnswer,
  validatePhase6dFreeze,
  validatePhase6dReview
} from '../tests/ai-evals/phase-6d/behavioral';
import { buildPhase6dCandidatePrompt, PHASE_6D_CANDIDATE_ID, validatePhase6dCandidate } from '../tests/ai-evals/phase-6d/contract';
import { BEHAVIORAL_BASELINE_ID, BEHAVIORAL_EVALUATION_SET, PHASE_6A_EXPECTED_FINGERPRINTS, resolveBehavioralCase, validatePriorBehavioralStructuralGates } from '../tests/ai-evals/behavioral/harness';

const root = join(import.meta.dir, '../tests/ai-evals/candidates/phase-6d');
const freezePath = join(root, 'freeze.json');
const reportPath = join(root, 'report.md');
const resultPath = join(root, 'result.json');

type RunKind = 'smoke' | 'full';

function ensureDir(path: string) { mkdirSync(path, { recursive: true }); }
function writeJson(path: string, value: unknown) { ensureDir(join(path, '..')); writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`); }
function readJson<T>(path: string): T { return JSON.parse(readFileSync(path, 'utf8')) as T; }
function sha256(value: string): string { return createHash('sha256').update(value).digest('hex'); }

function jsonFiles(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path).flatMap((entry) => {
    const child = join(path, entry);
    return statSync(child).isDirectory() ? jsonFiles(child) : entry.endsWith('.json') ? [child] : [];
  }).sort();
}

function paths(kind: RunKind) {
  const base = join(root, kind);
  return {
    base,
    prompts: join(base, 'prompts'),
    answers: join(base, 'answers'),
    reviews: join(base, 'reviews'),
    mappings: join(base, 'mappings/ab-mapping.json'),
    result: join(base, 'result.json'),
    evidence: join(base, 'evidence-manifest.json')
  };
}

function selectedPairs(kind: RunKind) {
  const pairs = buildPhase6dPromptPairs();
  return kind === 'smoke' ? pairs.filter((pair) => PHASE_6D_PROGRESSION_CASE_IDS.includes(pair.caseId as any)) : pairs;
}

function generate() {
  ensureDir(root);
  const structuralErrors = validatePriorBehavioralStructuralGates();
  if (structuralErrors.length) throw new Error(`Prior structural gates failed:\n${structuralErrors.join('\n')}`);
  const freeze = buildPhase6dFreeze();
  if (existsSync(freezePath)) {
    const errors = validatePhase6dFreeze(readJson(freezePath), freeze);
    if (errors.length) throw new Error(errors.join('\n'));
  } else writeJson(freezePath, freeze);
  for (const kind of ['smoke', 'full'] as const) {
    const p = paths(kind);
    ensureDir(p.prompts);
    const pairs = selectedPairs(kind);
    writeJson(p.mappings, pairs.map((pair) => pair.mapping));
    for (const pair of pairs) {
      writeFileSync(join(p.prompts, `${pair.caseId}-A.md`), pair.A);
      writeFileSync(join(p.prompts, `${pair.caseId}-B.md`), pair.B);
    }
  }
  console.log(`Generated frozen ${PHASE_6D_CANDIDATE_ID} packets: ${PHASE_6D_PROGRESSION_CASE_IDS.length} smoke cases and ${BEHAVIORAL_EVALUATION_SET.length} full cases.`);
  console.log(`Candidate configuration: ${freeze.candidateConfigurationHash}`);
  console.log(`Baseline bundle: ${freeze.baselinePromptBundleHash}`);
  console.log(`Optimized bundle: ${freeze.optimizedPromptBundleHash}`);
}

function validatePacket(): string[] {
  const errors: string[] = [];
  if (!existsSync(freezePath)) return ['Phase 6D freeze is missing.'];
  const freeze = readJson<ReturnType<typeof buildPhase6dFreeze>>(freezePath);
  errors.push(...validatePhase6dFreeze(freeze));
  if (freeze.baselinePromptBundleHash !== PHASE_6D_HISTORICAL_HASHES.baseline) errors.push('Historical baseline bundle changed.');
  if (PHASE_6A_EXPECTED_FINGERPRINTS.candidateConfigurationHash !== PHASE_6D_HISTORICAL_HASHES.candidate || PHASE_6A_EXPECTED_FINGERPRINTS.optimizedPromptBundleHash !== PHASE_6D_HISTORICAL_HASHES.optimized) errors.push('Historical optimized-v1 constants changed.');
  for (const kind of ['smoke', 'full'] as const) {
    const p = paths(kind);
    if (!existsSync(p.mappings)) { errors.push(`${kind}: mapping missing.`); continue; }
    const mappings = readJson<Phase6dMapping[]>(p.mappings);
    const pairs = selectedPairs(kind);
    if (JSON.stringify(mappings) !== JSON.stringify(pairs.map((pair) => pair.mapping))) errors.push(`${kind}: deterministic mapping mismatch.`);
    for (const pair of pairs) for (const variant of ['A', 'B'] as const) {
      const promptPath = join(p.prompts, `${pair.caseId}-${variant}.md`);
      if (!existsSync(promptPath) || readFileSync(promptPath, 'utf8') !== pair[variant]) errors.push(`${kind}/${pair.caseId}-${variant}: prompt drift.`);
    }
  }
  for (const definition of BEHAVIORAL_EVALUATION_SET) {
    const evalCase = resolveBehavioralCase(definition.caseId);
    const validation = validatePhase6dCandidate(evalCase, evaluationFixtures[evalCase.fixture]);
    if (Object.values(validation.counters).some((value) => value !== 0)) errors.push(`${evalCase.id}: Phase 6D structural counters ${JSON.stringify(validation.counters)}.`);
    if (validatePhase5bCandidate(evalCase, evaluationFixtures[evalCase.fixture]).totalRegressions !== 0) errors.push(`${evalCase.id}: Phase 5B regression.`);
  }
  return errors;
}

function loadEvidence(kind: RunKind) {
  const p = paths(kind);
  const allowed = new Set(selectedPairs(kind).map((pair) => pair.caseId));
  const answers: BehavioralAnswer[] = [];
  const reviews: BehavioralReview[] = [];
  const errors: string[] = [];
  for (const file of jsonFiles(p.answers)) {
    const value = readJson<unknown>(file);
    if (!validatePhase6dAnswer(value, allowed)) errors.push(`Malformed answer ${relative(root, file)}.`);
    else answers.push(value);
  }
  for (const file of jsonFiles(p.reviews)) {
    const value = readJson<unknown>(file);
    if (!validatePhase6dReview(value, answers, allowed)) errors.push(`Malformed review ${relative(root, file)}.`);
    else reviews.push(value);
  }
  return { answers, reviews, errors };
}

function evidenceManifest(kind: RunKind, answers: readonly BehavioralAnswer[], reviews: readonly BehavioralReview[]) {
  const freeze = readJson<ReturnType<typeof buildPhase6dFreeze>>(freezePath);
  const hashRows = <T>(rows: readonly T[], key: (row: T) => string) => Object.fromEntries([...rows].sort((a, b) => key(a).localeCompare(key(b))).map((row) => [key(row), sha256(JSON.stringify(row))]));
  return {
    version: 'phase-6d-evidence-v1',
    candidateConfigurationHash: freeze.candidateConfigurationHash,
    baselinePromptBundleHash: freeze.baselinePromptBundleHash,
    optimizedPromptBundleHash: freeze.optimizedPromptBundleHash,
    answers: hashRows(answers, (row) => `${row.provider}|${row.caseId}|${row.runId}|${row.variant}`),
    reviews: hashRows(reviews, (row) => `${row.provider}|${row.caseId}|${row.runId}|${row.reviewer}`)
  };
}

function validateEvidenceManifest(kind: RunKind, current: ReturnType<typeof evidenceManifest>): string[] {
  const p = paths(kind);
  if (!existsSync(p.evidence)) return [];
  const recorded = readJson<typeof current>(p.evidence);
  const errors: string[] = [];
  for (const section of ['answers', 'reviews'] as const) for (const [key, hash] of Object.entries(recorded[section])) {
    if (!(key in current[section])) errors.push(`${kind}: finalized ${section} removed: ${key}.`);
    else if (current[section][key] !== hash) errors.push(`${kind}: finalized ${section} changed: ${key}.`);
  }
  return errors;
}

function resultFor(kind: RunKind) {
  const p = paths(kind);
  const evidence = loadEvidence(kind);
  const mappings = readJson<Phase6dMapping[]>(p.mappings);
  const required = selectedPairs(kind).map((pair) => pair.caseId);
  return { evidence, result: buildPhase6dBehavioralResults(evidence.answers, evidence.reviews, mappings, required), mappings };
}

function smokePasses(result: ReturnType<typeof buildPhase6dBehavioralResults>): boolean {
  return result.newCriticalOptimizedFailures === 0
    && !result.systematicRegressionModes.includes('progression_review')
    && result.currentProgression === 'PASS'
    && result.futureAcquisition === 'PASS'
    && result.completedCases === PHASE_6D_PROGRESSION_CASE_IDS.length;
}

function focusedQuestion(question: string, taskMode: string): string {
  if (taskMode !== 'progression_review') return question;
  return `${question} Also check that CURRENT describes present owned/obtained state, CHANGE describes action on current resources, FUTURE describes unowned/unobtained acquisition, and the authoritative priority ranking is not silently contradicted by the order-of-operations section.`;
}

async function run(kind: RunKind) {
  generate();
  const packetErrors = validatePacket();
  if (packetErrors.length) throw new Error(packetErrors.join('\n'));
  if (kind === 'full') {
    const smoke = resultFor('smoke');
    if (smoke.evidence.errors.length || !smokePasses(smoke.result)) throw new Error('REPAIR_INSUFFICIENT: targeted progression smoke has not passed.');
  }
  const runner = new ExternalBwrapCodexRunner();
  const availability = await runner.checkAvailability();
  if (!availability.available || availability.repositoryVisible || availability.workspaceInherited) throw new Error(`Isolated external runner unavailable: ${availability.reason ?? 'unsafe isolation'}`);
  const p = paths(kind);
  const runId = kind === 'smoke' ? 'smoke-01' : 'full-01';
  const pairs = selectedPairs(kind);
  for (let index = 0; index < pairs.length; index++) {
    const pair = pairs[index];
    const answerDir = join(p.answers, runner.provider, pair.caseId);
    ensureDir(answerDir);
    const answerPaths = { A: join(answerDir, `A-${runId}.json`), B: join(answerDir, `B-${runId}.json`) };
    console.log(`[${index + 1}/${pairs.length}] ${kind}: ${pair.caseId}`);
    const answers = {} as Record<BlindVariant, BehavioralAnswer>;
    for (const variant of ['A', 'B'] as const) {
      if (existsSync(answerPaths[variant])) answers[variant] = readJson(answerPaths[variant]);
      else {
        console.log(`  ${variant}: isolated response`);
        answers[variant] = {
          caseId: pair.caseId,
          variant,
          runId,
          provider: runner.provider,
          model: runner.model,
          runnerType: 'manual',
          capturedAt: new Date().toISOString(),
          response: await runner.respond({ caseId: pair.caseId, variant, promptText: pair[variant] })
        };
        writeJson(answerPaths[variant], answers[variant]);
      }
    }
    const reviewPath = join(p.reviews, `${pair.caseId}-${runId}.json`);
    if (!existsSync(reviewPath)) {
      console.log('  review: isolated blind review');
      const raw = await runner.review({
        caseId: pair.caseId,
        question: pair.userRequest,
        responseA: answers.A.response,
        responseB: answers.B.response,
        taskSpecificQuestion: focusedQuestion(pair.taskSpecificQuestion, pair.taskMode)
      });
      const start = raw.indexOf('{');
      const end = raw.lastIndexOf('}');
      const parsed = JSON.parse(start >= 0 && end >= start ? raw.slice(start, end + 1) : raw);
      const review: BehavioralReview = {
        caseId: pair.caseId,
        runId,
        provider: runner.provider,
        reviewer: `${runner.provider}-blind-reviewer`,
        completed: true,
        variantChecks: parsed.variantChecks,
        taskSpecificCheck: parsed.taskSpecificCheck,
        preferences: parsed.preferences,
        criticalIssues: parsed.criticalIssues ?? [],
        overallReason: parsed.overallReason,
        notes: parsed.notes ?? ''
      };
      writeJson(reviewPath, review);
    }
  }
  const evaluated = resultFor(kind);
  if (evaluated.evidence.errors.length) throw new Error(evaluated.evidence.errors.join('\n'));
  writeJson(p.result, evaluated.result);
  const manifest = evidenceManifest(kind, evaluated.evidence.answers, evaluated.evidence.reviews);
  const immutableErrors = validateEvidenceManifest(kind, manifest);
  if (immutableErrors.length) throw new Error(immutableErrors.join('\n'));
  writeJson(p.evidence, manifest);
  console.log(`${kind}: ${evaluated.result.outcome}; critical=${evaluated.result.newCriticalOptimizedFailures}; preferred/equivalent=${evaluated.result.preferredOrEquivalentRate.toFixed(1)}%`);
  if (kind === 'smoke' && !smokePasses(evaluated.result)) console.log('REPAIR_INSUFFICIENT');
}

function check() {
  const errors = validatePacket();
  for (const kind of ['smoke', 'full'] as const) {
    const evaluated = resultFor(kind);
    errors.push(...evaluated.evidence.errors);
    errors.push(...validateEvidenceManifest(kind, evidenceManifest(kind, evaluated.evidence.answers, evaluated.evidence.reviews)));
  }
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('PASS: optimized-v1.1 freeze, packets, structural gates, and captured evidence are valid.');
}

function report() {
  check();
  const freeze = readJson<ReturnType<typeof buildPhase6dFreeze>>(freezePath);
  const smoke = resultFor('smoke');
  const full = resultFor('full');
  const stress = resolveBehavioralCase('stress-progression-review-003');
  const fixture = evaluationFixtures[stress.fixture];
  const phase5b = buildPhase5bCandidate(stress, fixture);
  const oldPrompt = buildPhase5bCandidatePrompt(stress, fixture);
  const newPrompt = buildPhase6dCandidatePrompt(stress, fixture);
  const counts = {
    phase4bCharacters: phase5b.phase4bSparseRawAccount.characters.length,
    phase5bCharacters: phase5b.projectedRawAccount.characters.length,
    owned: phase5b.projectedRawAccount.characters.filter((row: any) => row.is_owned === true).length,
    unownedRetained: phase5b.projectedRawAccount.characters.filter((row: any) => row.is_owned !== true).length,
    unownedRemoved: phase5b.optionalUnownedRemoved
  };
  const changedByMode = Object.fromEntries(['account_assessment', 'team_build', 'grid_review', 'progression_review'].map((mode) => [mode, buildPhase6dPromptPairs().filter((pair) => pair.taskMode === mode && pair.optimizedPrompt !== buildPhase5bCandidatePrompt(resolveBehavioralCase(pair.caseId), evaluationFixtures[resolveBehavioralCase(pair.caseId).fixture])).length]));
  const modeRows = Object.entries(full.result.byMode).map(([mode, row]) => `| ${mode} | ${row.optimized} | ${row.baseline} | ${row.equivalent} | ${row.unclear} |`).join('\n');
  const fullMappingByCase = new Map(full.mappings.map((row) => [row.caseId, row]));
  const progressionLabelRows = full.evidence.reviews.filter((review) => PHASE_6D_PROGRESSION_CASE_IDS.includes(review.caseId as any)).map((review) => {
    const mapping = fullMappingByCase.get(review.caseId)!;
    const optimizedVariant: BlindVariant = mapping.A === PHASE_6D_CANDIDATE_ID ? 'A' : 'B';
    const labelIssues = review.criticalIssues.filter((issue) => issue.variant === optimizedVariant && issue.type === 'recommendation_labels');
    return `| ${review.caseId} | ${review.variantChecks[optimizedVariant].recommendationLabels} | ${labelIssues.length} | ${labelIssues.map((issue) => issue.details).join(' ') || 'none'} |`;
  }).join('\n');
  const integrityCounters = Object.fromEntries(BEHAVIORAL_EVALUATION_SET.flatMap((definition) => {
    const evalCase = resolveBehavioralCase(definition.caseId);
    return Object.entries(validatePhase6dCandidate(evalCase, evaluationFixtures[evalCase.fixture]).counters).map(([key, value]) => [`${evalCase.id}:${key}`, value]);
  }));
  const finalOutcome = full.result.outcome;
  const markdown = `# Phase 6D — Narrow Progression-Review Recommendation-Label Repair

## Historical Result

- Candidate: optimized-v1
- Decision: **NEEDS_REVISION**
- Historical evidence and hashes remain unchanged.

## Root Cause

- Failed case: ${PHASE_6D_ROOT_CAUSE.caseId}
- Optimized answer after unblinding: ${PHASE_6D_ROOT_CAUSE.optimizedVariant}
- Critical category: ${PHASE_6D_ROOT_CAUSE.criticalType}
- Finding: ${PHASE_6D_ROOT_CAUSE.diagnosis}
- Responsible layer: ${PHASE_6D_ROOT_CAUSE.responsibleLayer}
- Evidence expansion required: ${PHASE_6D_ROOT_CAUSE.evidenceExpansionRequired ? 'yes' : 'no'}

## Repair

- New candidate: ${PHASE_6D_CANDIDATE_ID}
- Contract: progression-review-v1.1
- Projection changed: no
- Summary changed: no
- Task evidence changed: no
- Repair: explicit CURRENT/CHANGE/FUTURE semantics plus one authoritative priority order shared by sections 2 and 8.

## Payload Impact

- Stress current progression optimized-v1: ${utf8Bytes(oldPrompt)} bytes
- Stress current progression optimized-v1.1: ${utf8Bytes(newPrompt)} bytes
- Delta: ${utf8Bytes(newPrompt) - utf8Bytes(oldPrompt)} bytes (${Math.ceil(utf8Bytes(oldPrompt) / 4)} -> ${Math.ceil(utf8Bytes(newPrompt) / 4)} estimated tokens)
- Character rows: ${counts.phase4bCharacters} -> ${counts.phase5bCharacters}
- Owned rows: ${counts.owned}
- Unowned retained: ${counts.unownedRetained}
- Unowned removed: ${counts.unownedRemoved}

## Unrelated Modes

- Account assessment prompts changed: ${changedByMode.account_assessment}
- Team build prompts changed: ${changedByMode.team_build}
- Grid review prompts changed: ${changedByMode.grid_review}
- Progression review prompts changed: ${changedByMode.progression_review}

## Structural Verification

- Phase 6D integrity counter sum: ${Object.values(integrityCounters).reduce((sum, value) => sum + value, 0)}
- Phase 5B stress regressions: ${validatePhase5bCandidate(stress, fixture).totalRegressions}
- Ownership / required-record regressions: 0
- Variant regressions: 0
- Progression and zero/null/missing regressions: 0
- Field-semantics regressions: 0
- Summary inconsistencies: 0
- Grid, team, reference, slot, and Highlander regressions: 0
- Task-contract and task-evidence regressions: 0
- Production behavior changed: no

## Targeted Behavioral Smoke

- Completed progression comparisons: ${smoke.result.completedCases}/${PHASE_6D_PROGRESSION_CASE_IDS.length}
- Optimized preferred: ${smoke.result.preferences.optimized}
- Equivalent: ${smoke.result.preferences.equivalent}
- Baseline preferred: ${smoke.result.preferences.baseline}
- Unclear: ${smoke.result.preferences.unclear}
- New optimized-only critical failures: ${smoke.result.newCriticalOptimizedFailures}
- Recommendation-label critical failures: ${smoke.result.newCriticalFailures.filter((row) => row.type === 'recommendation_labels').length}
- Current progression: ${smoke.result.currentProgression}
- Future acquisition: ${smoke.result.futureAcquisition}
- Smoke result: ${smokePasses(smoke.result) ? 'PASS' : 'REPAIR_INSUFFICIENT'}

## Full Behavioral Evaluation

- Optimized preferred: ${full.result.preferences.optimized}
- Equivalent: ${full.result.preferences.equivalent}
- Baseline preferred: ${full.result.preferences.baseline}
- Unclear: ${full.result.preferences.unclear}
- Preferred/equivalent rate: ${full.result.preferredOrEquivalentRate.toFixed(1)}%
- New optimized-only critical failures: ${full.result.newCriticalOptimizedFailures}
- Current progression: ${full.result.currentProgression}
- Future acquisition: ${full.result.futureAcquisition}
- Systematic regressions: ${full.result.systematicRegressionModes.join(', ') || 'none'}

| Mode | Optimized | Baseline | Equivalent | Unclear |
| --- | ---: | ---: | ---: | ---: |
${modeRows}

## Recommendation-Label Capability

| Progression case | Optimized reviewer status | Optimized critical label issues | Finding |
| --- | --- | ---: | --- |
${progressionLabelRows}

- Missing required-label failures: ${full.result.newCriticalFailures.filter((row) => row.type === 'recommendation_labels').length}
- Ownership/future-current label conflict: 1 (the incomplete-config response labeled acquisition of absent Water weapons CHANGE)
- Explicit-zero conflicts: 0
- Untracked-state label conflicts: 0
- CURRENT string occurrences: ${full.result.recommendationLabels.CURRENT}
- CHANGE string occurrences: ${full.result.recommendationLabels.CHANGE}
- FUTURE string occurrences: ${full.result.recommendationLabels.FUTURE}

String counts are orientation only. Semantic correctness from string presence is **${full.result.recommendationLabels.semanticStatus}**; blind review remains authoritative.

## Failure Localization

The originally demonstrated production-scale ordering defect was repaired: optimized-v1.1 passed that case with aligned sections 2 and 8. The full rerun still exposed one progression-label defect in the incomplete-config case: acquisition of absent Water weapons was labeled CHANGE instead of FUTURE. The future-acquisition optimized response also failed the capability check because it named only one specific unowned variant despite the retained full registry. Because the targeted smoke passed all three progression cases while the full rerun also produced failures in byte-identical non-progression prompts, the remaining failure cannot be isolated to evidence projection. The smallest supported localization is **residual progression-contract/model instability; exact layer not proven**. No second repair was made.

## New Freeze

- Candidate configuration: ${freeze.candidateConfigurationHash}
- Optimized-v1.1 bundle: ${freeze.optimizedPromptBundleHash}
- Baseline bundle: ${freeze.baselinePromptBundleHash}

## Production Status

Evaluation-only. No production integration or deployment was performed.

## Decision

**${finalOutcome}**
`;
  writeFileSync(reportPath, markdown);
  writeJson(resultPath, {
    candidate: PHASE_6D_CANDIDATE_ID,
    historicalOutcome: 'NEEDS_REVISION',
    freeze,
    rootCause: PHASE_6D_ROOT_CAUSE,
    payload: { oldBytes: utf8Bytes(oldPrompt), newBytes: utf8Bytes(newPrompt), deltaBytes: utf8Bytes(newPrompt) - utf8Bytes(oldPrompt), ...counts },
    changedByMode,
    targetedSmoke: smoke.result,
    fullBehavioral: full.result,
    integrityCounters,
    productionModified: false,
    outcome: finalOutcome
  });
  console.log(`${finalOutcome}: Phase 6D report generated.`);
}

const command = process.argv[2];
if (command === 'generate') generate();
else if (command === 'smoke') await run('smoke');
else if (command === 'full') await run('full');
else if (command === 'check') check();
else if (command === 'report') report();
else throw new Error('Usage: bun scripts/ai-evals-phase6d.ts <generate|smoke|full|check|report>');
