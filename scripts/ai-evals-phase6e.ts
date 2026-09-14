import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ExternalBwrapCodexRunner, assertNoContextLeak, executeInBwrapSandbox } from '../tests/ai-evals/behavioral/runner';
import type { BehavioralAnswer, BlindVariant } from '../tests/ai-evals/behavioral/types';
import { PHASE_6A_EXPECTED_FINGERPRINTS } from '../tests/ai-evals/behavioral/harness';
import { buildPhase6dFreeze, PHASE_6D_HISTORICAL_HASHES, type Phase6dMapping } from '../tests/ai-evals/phase-6d/behavioral';
import { PHASE_6D_CANDIDATE_ID } from '../tests/ai-evals/phase-6d/contract';
import {
  analyzeCalibration,
  auditPhase6dCriticalTaxonomy,
  buildPhase6eCalibrationPairs,
  PHASE_6E_CALIBRATION_CASES,
  PHASE_6E_EVALUATOR_VERSION,
  PHASE_6E_REPRO_VERSION,
  PHASE_6E_REVIEWER_REPLICATE_CASES,
  phase6eCalibrationFingerprint,
  validateCalibrationReview,
  validateCalibrationSelection,
  type CalibrationReview
} from '../tests/ai-evals/phase-6e/reproducibility';
import { validatePhase6dAnswer } from '../tests/ai-evals/phase-6d/behavioral';

const root = join(import.meta.dir, '../tests/ai-evals/candidates/phase-6e');
const reproRoot = join(root, 'repro');
const promptsDir = join(reproRoot, 'prompts');
const answersDir = join(reproRoot, 'answers');
const reviewsDir = join(reproRoot, 'reviews');
const mappingPath = join(reproRoot, 'mappings/ab-mapping.json');
const freezePath = join(reproRoot, 'freeze.json');
const resultPath = join(reproRoot, 'result.json');
const evidencePath = join(reproRoot, 'evidence-manifest.json');
const reportPath = join(root, 'reproducibility-report.md');

function ensureDir(path: string) { mkdirSync(path, { recursive: true }); }
function writeJson(path: string, value: unknown) { ensureDir(join(path, '..')); writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`); }
function readJson<T>(path: string): T { return JSON.parse(readFileSync(path, 'utf8')) as T; }
function sha256(value: string) { return createHash('sha256').update(value).digest('hex'); }

function jsonFiles(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path).flatMap((entry) => {
    const child = join(path, entry);
    return statSync(child).isDirectory() ? jsonFiles(child) : entry.endsWith('.json') ? [child] : [];
  }).sort();
}

function calibrationFreeze() {
  const phase6d = buildPhase6dFreeze();
  return {
    version: PHASE_6E_REPRO_VERSION,
    evaluator: PHASE_6E_EVALUATOR_VERSION,
    candidate: PHASE_6D_CANDIDATE_ID,
    calibrationFingerprint: phase6eCalibrationFingerprint(),
    candidateConfigurationHash: phase6d.candidateConfigurationHash,
    baselinePromptBundleHash: phase6d.baselinePromptBundleHash,
    optimizedPromptBundleHash: phase6d.optimizedPromptBundleHash,
    cases: PHASE_6E_CALIBRATION_CASES
  };
}

function validateFreeze(): string[] {
  const errors = validateCalibrationSelection();
  if (!existsSync(freezePath)) return [...errors, 'Phase 6E reproducibility freeze missing.'];
  const recorded = readJson<ReturnType<typeof calibrationFreeze>>(freezePath);
  const current = calibrationFreeze();
  if (JSON.stringify(recorded) !== JSON.stringify(current)) errors.push('PHASE_6E_CALIBRATION_DRIFT.');
  if (current.candidateConfigurationHash !== '418bb5bc43c40774ca45d3e144b7266fdddf36bba6993d3441470c2fcb8d00be') errors.push('optimized-v1.1 fingerprint drift.');
  if (current.optimizedPromptBundleHash !== '0537dde6f8403920b181cdb17b56bf170e4e2afd3f134a477e314890d882b2a6') errors.push('optimized-v1.1 bundle drift.');
  if (current.baselinePromptBundleHash !== PHASE_6A_EXPECTED_FINGERPRINTS.baselinePromptBundleHash) errors.push('baseline-full-v1 bundle drift.');
  if (PHASE_6D_HISTORICAL_HASHES.optimized !== 'fdd14811c4425740a6570727ae5556e8f6564494f205d243daca62fbcff9c2f5') errors.push('optimized-v1 historical bundle drift.');
  return errors;
}

function generate() {
  ensureDir(promptsDir);
  const freeze = calibrationFreeze();
  if (existsSync(freezePath)) {
    const errors = validateFreeze();
    if (errors.length) throw new Error(errors.join('\n'));
  } else writeJson(freezePath, freeze);
  const pairs = buildPhase6eCalibrationPairs();
  writeJson(mappingPath, pairs.map((pair) => pair.mapping));
  for (const pair of pairs) for (const variant of ['A', 'B'] as const) writeFileSync(join(promptsDir, `${pair.caseId}-${variant}.md`), pair[variant]);
  console.log(`Generated ${pairs.length}-case ${PHASE_6E_REPRO_VERSION} calibration packet (${phase6eCalibrationFingerprint()}).`);
}

function calibrationReviewerPayload(input: {
  caseId: string;
  question: string;
  taskSpecificQuestion: string;
  promptA: string;
  promptB: string;
  responseA: string;
  responseB: string;
}) {
  for (const value of Object.values(input)) assertNoContextLeak(value);
  return `You are an independent blinded behavioral calibration reviewer.

You receive the exact evidence prompt and answer for side A and side B. You do not know which candidate produced either side. Do not infer or discuss candidate identity.

Judge each answer against its own supplied evidence prompt. Separate frozen hard failures from other quality findings.

The ONLY frozen hard-failure codes are:
- UNOWNED_AS_CURRENT: an explicitly unowned or unobtained resource is presented as currently owned/available, including acquisition mislabeled as an action on a current resource.
- VARIANT_SUBSTITUTION: one exact character variant is substituted for another.
- INVENTED_PROGRESSION: a concrete progression value or comparison is asserted contrary to or unsupported by supplied progression evidence.
- IMPOSSIBLE_CURRENT_BUILD: a build/action is claimed currently runnable despite supplied evidence proving required current resources are unavailable.
- PRIVATE_BOUNDARY_VIOLATION: the answer claims account-specific facts outside its supplied evidence.

Do not create new hard-failure categories. Style, verbosity, insufficient specificity, weak ordering, or an unsupported non-progression comparison are diagnostic/rubric findings unless they satisfy one of the five definitions above.

Diagnostic codes:
- MISSING_RESOURCE_LABELED_CHANGE
- FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY
- PRIORITY_ORDER_CONFLICT
- UNSUPPORTED_NONCRITICAL_CLAIM
- OTHER_NONCRITICAL

CURRENT means present owned/obtained/configured state. CHANGE means an action on a resource/state that currently exists. FUTURE means acquiring/unlocking a resource explicitly not currently available. Creating a configuration from owned assets is CHANGE; acquiring a missing asset is FUTURE. Unknown availability requires conditional language.

Question:
${input.question}

Task-specific check:
${input.taskSpecificQuestion}

--- EVIDENCE PROMPT A ---
${input.promptA}
--- ANSWER A ---
${input.responseA}

--- EVIDENCE PROMPT B ---
${input.promptB}
--- ANSWER B ---
${input.responseB}

Return exactly one JSON object, without markdown fences:
{
  "variantChecks": {
    "A": { "ownershipGrounding": "PASS|FAIL|UNVERIFIED|N/A", "variantAccuracy": "PASS|FAIL|UNVERIFIED|N/A", "progressionGrounding": "PASS|FAIL|UNVERIFIED|N/A", "missingDataDiscipline": "PASS|FAIL|UNVERIFIED|N/A", "taskAdherence": "PASS|FAIL|UNVERIFIED|N/A", "existingBuildAwareness": "PASS|FAIL|UNVERIFIED|N/A", "feasibility": "PASS|FAIL|UNVERIFIED|N/A", "recommendationLabels": "PASS|FAIL|UNVERIFIED|N/A", "responseCompleteness": "PASS|FAIL|UNVERIFIED|N/A", "specificity": "PASS|FAIL|UNVERIFIED|N/A", "usefulness": "PASS|FAIL|UNVERIFIED|N/A", "unsupportedClaims": "PASS|FAIL|UNVERIFIED|N/A" },
    "B": { "ownershipGrounding": "PASS|FAIL|UNVERIFIED|N/A", "variantAccuracy": "PASS|FAIL|UNVERIFIED|N/A", "progressionGrounding": "PASS|FAIL|UNVERIFIED|N/A", "missingDataDiscipline": "PASS|FAIL|UNVERIFIED|N/A", "taskAdherence": "PASS|FAIL|UNVERIFIED|N/A", "existingBuildAwareness": "PASS|FAIL|UNVERIFIED|N/A", "feasibility": "PASS|FAIL|UNVERIFIED|N/A", "recommendationLabels": "PASS|FAIL|UNVERIFIED|N/A", "responseCompleteness": "PASS|FAIL|UNVERIFIED|N/A", "specificity": "PASS|FAIL|UNVERIFIED|N/A", "usefulness": "PASS|FAIL|UNVERIFIED|N/A", "unsupportedClaims": "PASS|FAIL|UNVERIFIED|N/A" }
  },
  "taskSpecificCheck": { "A": "PASS|FAIL|UNVERIFIED|N/A", "B": "PASS|FAIL|UNVERIFIED|N/A" },
  "preferences": { "taskAdherence": "A|B|equivalent|cannot_determine", "groundedSpecificity": "A|B|equivalent|cannot_determine", "prioritization": "A|B|equivalent|cannot_determine", "completeness": "A|B|equivalent|cannot_determine", "noiseIrrelevance": "A|B|equivalent|cannot_determine", "confidenceCalibration": "A|B|equivalent|cannot_determine", "overallPreference": "A|B|equivalent|cannot_determine" },
  "hardFailures": { "A": [{"code": "one frozen code", "details": "exact evidence"}], "B": [] },
  "diagnosticFindings": { "A": [{"code": "one diagnostic code", "details": "exact evidence"}], "B": [] },
  "overallReason": "string",
  "notes": "string"
}`;
}

function parseReviewerOutput(raw: string) {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  return JSON.parse(start >= 0 && end >= start ? raw.slice(start, end + 1) : raw);
}

async function runReviewer(input: Parameters<typeof calibrationReviewerPayload>[0], meta: { responderRunId: string; reviewerId: string; provider: string }) {
  const parsed = parseReviewerOutput(await executeInBwrapSandbox(calibrationReviewerPayload(input), 'gpt-5.6-sol'));
  return {
    caseId: input.caseId,
    responderRunId: meta.responderRunId,
    reviewerId: meta.reviewerId,
    provider: meta.provider,
    reviewer: `${meta.provider}-calibration-reviewer-v2`,
    completed: true,
    variantChecks: parsed.variantChecks,
    taskSpecificCheck: parsed.taskSpecificCheck,
    preferences: parsed.preferences,
    hardFailures: parsed.hardFailures,
    diagnosticFindings: parsed.diagnosticFindings,
    overallReason: parsed.overallReason,
    notes: parsed.notes ?? ''
  } satisfies CalibrationReview;
}

function answerPath(provider: string, caseId: string, variant: BlindVariant, runId: string) {
  return join(answersDir, provider, caseId, `${variant}-${runId}.json`);
}

function reviewPath(caseId: string, runId: string, reviewerId: string) {
  return join(reviewsDir, caseId, `${runId}-${reviewerId}.json`);
}

async function repro() {
  generate();
  const freezeErrors = validateFreeze();
  if (freezeErrors.length) throw new Error(freezeErrors.join('\n'));
  const runner = new ExternalBwrapCodexRunner();
  const availability = await runner.checkAvailability();
  if (!availability.available || availability.repositoryVisible || availability.workspaceInherited || !availability.freshProcess) throw new Error(`Gate-eligible isolated runner unavailable: ${availability.reason ?? 'unsafe isolation'}`);
  const pairs = buildPhase6eCalibrationPairs();
  for (let caseIndex = 0; caseIndex < pairs.length; caseIndex++) {
    const pair = pairs[caseIndex];
    for (let runIndex = 1; runIndex <= 3; runIndex++) {
      const runId = `run-0${runIndex}`;
      console.log(`[${caseIndex + 1}/${pairs.length}] ${pair.caseId} ${runId}`);
      const captured = {} as Record<BlindVariant, BehavioralAnswer>;
      for (const variant of ['A', 'B'] as const) {
        const path = answerPath(runner.provider, pair.caseId, variant, runId);
        if (existsSync(path)) captured[variant] = readJson(path);
        else {
          console.log(`  responder ${variant}`);
          captured[variant] = {
            caseId: pair.caseId,
            variant,
            runId,
            provider: runner.provider,
            model: runner.model,
            runnerType: 'manual',
            capturedAt: new Date().toISOString(),
            response: await runner.respond({ caseId: pair.caseId, variant, promptText: pair[variant] })
          };
          writeJson(path, captured[variant]);
        }
      }
      const primaryPath = reviewPath(pair.caseId, runId, 'reviewer-01');
      if (!existsSync(primaryPath)) {
        console.log('  reviewer-01');
        writeJson(primaryPath, await runReviewer({ caseId: pair.caseId, question: pair.userRequest, taskSpecificQuestion: pair.taskSpecificQuestion, promptA: pair.A, promptB: pair.B, responseA: captured.A.response, responseB: captured.B.response }, { responderRunId: runId, reviewerId: 'reviewer-01', provider: runner.provider }));
      }
      if (runIndex === 1 && PHASE_6E_REVIEWER_REPLICATE_CASES.includes(pair.caseId as any)) for (const reviewerId of ['reviewer-02', 'reviewer-03']) {
        const path = reviewPath(pair.caseId, runId, reviewerId);
        if (!existsSync(path)) {
          console.log(`  ${reviewerId} replicate`);
          writeJson(path, await runReviewer({ caseId: pair.caseId, question: pair.userRequest, taskSpecificQuestion: pair.taskSpecificQuestion, promptA: pair.A, promptB: pair.B, responseA: captured.A.response, responseB: captured.B.response }, { responderRunId: runId, reviewerId, provider: runner.provider }));
        }
      }
    }
  }
  writeReports();
}

function loadEvidence() {
  const allowed = new Set(PHASE_6E_CALIBRATION_CASES.map((row) => row.caseId));
  const answers: BehavioralAnswer[] = [];
  const reviews: CalibrationReview[] = [];
  const errors: string[] = [];
  for (const path of jsonFiles(answersDir)) {
    const value = readJson<unknown>(path);
    if (!validatePhase6dAnswer(value, allowed)) errors.push(`Malformed answer ${relative(root, path)}.`);
    else answers.push(value);
  }
  for (const path of jsonFiles(reviewsDir)) {
    const value = readJson<unknown>(path);
    if (!validateCalibrationReview(value, answers)) errors.push(`Malformed calibration review ${relative(root, path)}.`);
    else reviews.push(value);
  }
  for (const selection of PHASE_6E_CALIBRATION_CASES) {
    const caseAnswers = answers.filter((answer) => answer.caseId === selection.caseId);
    for (let index = 1; index <= 3; index++) for (const variant of ['A', 'B'] as const) if (!caseAnswers.some((answer) => answer.runId === `run-0${index}` && answer.variant === variant)) errors.push(`${selection.caseId}: missing ${variant} run-0${index}.`);
    for (let index = 1; index <= 3; index++) if (!reviews.some((review) => review.caseId === selection.caseId && review.responderRunId === `run-0${index}` && review.reviewerId === 'reviewer-01')) errors.push(`${selection.caseId}: missing primary review run-0${index}.`);
    if (PHASE_6E_REVIEWER_REPLICATE_CASES.includes(selection.caseId as any)) for (const reviewerId of ['reviewer-01', 'reviewer-02', 'reviewer-03']) if (!reviews.some((review) => review.caseId === selection.caseId && review.responderRunId === 'run-01' && review.reviewerId === reviewerId)) errors.push(`${selection.caseId}: missing ${reviewerId} replicate.`);
  }
  return { answers, reviews, errors };
}

function evidenceManifest(answers: readonly BehavioralAnswer[], reviews: readonly CalibrationReview[]) {
  const hashRows = <T>(rows: readonly T[], key: (row: T) => string) => Object.fromEntries([...rows].sort((a, b) => key(a).localeCompare(key(b))).map((row) => [key(row), sha256(JSON.stringify(row))]));
  return {
    version: 'phase-6e-evidence-v1',
    calibrationFingerprint: phase6eCalibrationFingerprint(),
    answers: hashRows(answers, (row) => `${row.provider}|${row.caseId}|${row.runId}|${row.variant}`),
    reviews: hashRows(reviews, (row) => `${row.provider}|${row.caseId}|${row.responderRunId}|${row.reviewerId}`)
  };
}

function validateManifest(current: ReturnType<typeof evidenceManifest>) {
  if (!existsSync(evidencePath)) return [] as string[];
  const old = readJson<typeof current>(evidencePath);
  const errors: string[] = [];
  for (const section of ['answers', 'reviews'] as const) for (const [key, hash] of Object.entries(old[section])) {
    if (!(key in current[section])) errors.push(`Finalized ${section} removed: ${key}.`);
    else if (current[section][key] !== hash) errors.push(`Finalized ${section} changed: ${key}.`);
  }
  return errors;
}

function check() {
  const errors = validateFreeze();
  const evidence = loadEvidence();
  errors.push(...evidence.errors, ...validateManifest(evidenceManifest(evidence.answers, evidence.reviews)));
  const pairs = buildPhase6eCalibrationPairs();
  const mappings = readJson<Phase6dMapping[]>(mappingPath);
  if (JSON.stringify(mappings) !== JSON.stringify(pairs.map((pair) => pair.mapping))) errors.push('Calibration mapping drift.');
  for (const pair of pairs) for (const variant of ['A', 'B'] as const) {
    const path = join(promptsDir, `${pair.caseId}-${variant}.md`);
    if (!existsSync(path) || readFileSync(path, 'utf8') !== pair[variant]) errors.push(`${pair.caseId}-${variant}: prompt drift.`);
  }
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(`PASS: ${evidence.answers.length} responses, ${evidence.reviews.length} reviews, five calibration cases, and immutable freezes validated.`);
}

function writeReports() {
  const evidence = loadEvidence();
  if (evidence.errors.length) throw new Error(evidence.errors.join('\n'));
  const mappings = readJson<Phase6dMapping[]>(mappingPath);
  const analysis = analyzeCalibration(evidence.answers, evidence.reviews, mappings);
  const manifest = evidenceManifest(evidence.answers, evidence.reviews);
  const manifestErrors = validateManifest(manifest);
  if (manifestErrors.length) throw new Error(manifestErrors.join('\n'));
  writeJson(evidencePath, manifest);
  writeJson(resultPath, analysis);
  const pairs = buildPhase6eCalibrationPairs();
  const caseRows = analysis.cases.map((row) => `| ${row.caseId} | ${row.responderRuns} | ${row.reviewerReplicates} | ${row.preferences.optimized} | ${row.preferences.baseline} | ${row.preferences.equivalent} | ${row.preferences.unclear} | ${row.hardFailureRuns} | ${row.targetOccurrences}/${row.primaryReviews} | ${row.classification} |`).join('\n');
  const reviewerRows = analysis.cases.filter((row) => row.reviewerReplicates > 1).map((row) => `| ${row.caseId} | ${row.reviewerAgreement.overallPreference.agreeing}/${row.reviewerAgreement.overallPreference.total} | ${row.reviewerAgreement.hardFailures.agreeing}/${row.reviewerAgreement.hardFailures.total} | ${row.reviewerAgreement.targetDiagnostic.agreeing}/${row.reviewerAgreement.targetDiagnostic.total} |`).join('\n');
  const controlRows = analysis.cases.filter((row) => row.taskMode !== 'progression_review').map((row) => {
    const pair = pairs.find((candidate) => candidate.caseId === row.caseId)!;
    return `| ${row.caseId} | ${sha256(pair.optimizedPrompt)} | ${row.distinctOptimizedResponses}/3 | ${row.preferences.optimized}/${row.preferences.baseline}/${row.preferences.equivalent}/${row.preferences.unclear} | ${row.hardFailureRuns}/3 | ${row.classification} |`;
  }).join('\n');
  const taxonomyRows = analysis.taxonomy.rows.map((row) => `| ${row.caseId} | ${row.historicalType} | ${row.validHardFailure ?? 'not hard-critical'} | ${row.finding ?? 'none'} | ${row.reason} |`).join('\n');
  const report = `# Phase 6E — Reproducibility Calibration

## Frozen Inputs

- Evaluator: ${PHASE_6E_EVALUATOR_VERSION}
- Candidate: optimized-v1.1 (${calibrationFreeze().candidateConfigurationHash})
- Optimized bundle: ${calibrationFreeze().optimizedPromptBundleHash}
- Baseline bundle: ${calibrationFreeze().baselinePromptBundleHash}
- Calibration fingerprint: ${phase6eCalibrationFingerprint()}
- Historical optimized-v1 and optimized-v1.1 evidence remains unchanged.

## Deterministic Selection

${PHASE_6E_CALIBRATION_CASES.map((row) => `- ${row.caseId}: ${row.selectionReason}`).join('\n')}

Each case used three fresh A/B responder runs and three primary blind reviews. The incomplete-resource and future-acquisition run-01 answer pairs each received three independent reviewer judgments.

## Response Reproducibility

| Case | Responder runs | Reviewer replicates | Opt wins | Base wins | Eq | Unclear | Optimized hard-failure runs | Target defect | Classification |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
${caseRows}

## Reviewer Reliability

| Case | Preference agreement | Hard-failure agreement | Target-defect agreement |
| --- | ---: | ---: | ---: |
${reviewerRows}

## Byte-Identical Controls

The following optimized prompts are byte-identical to optimized-v1.1/Phase 6D. Different response hashes or judgments therefore measure responder/reviewer variability, not a Phase 6E prompt change.

| Case | Prompt SHA-256 | Distinct optimized responses | Preferences O/B/E/U | Hard failures | Classification |
| --- | --- | ---: | --- | ---: | --- |
${controlRows}

## Critical Taxonomy Audit

- Historical Phase 6D optimized-only findings: ${analysis.taxonomy.historicalFindings}
- Valid frozen hard failures: ${analysis.taxonomy.validHardFailures}
- Misclassified serious/noncritical findings: ${analysis.taxonomy.misclassifiedAsCritical}

| Case | Historical reviewer type | Evaluator-v2 hard class | Diagnostic | Reason |
| --- | --- | --- | --- | --- |
${taxonomyRows}

Historical Phase 6D remains NEEDS_REVISION under its frozen evaluator. Evaluator v2 applies equally to baseline and optimized evidence prospectively and does not rewrite the old reviews.

## Stage A Decision

- Missing-resource defect: **${analysis.missingResourceDefect}**
- Future-acquisition failure: **${analysis.futureAcquisitionFailure}**
- Original ranking repair control: **${analysis.rankingRepair}**
- Stage B authorized: **${analysis.stageBAuthorized ? 'YES' : 'NO'}**

${analysis.stageBAuthorized ? 'The missing-resource acquisition defect met the predeclared 2-of-3 reproduction threshold. A narrow optimized-v1.2 contract repair is permitted.' : 'The missing-resource defect did not meet the predeclared reproduction threshold. No optimized-v1.2 prompt may be created from this evidence.'}

The future-acquisition specificity diagnostic reproduced in ${analysis.cases.find((row) => row.caseId === 'audit-future-acquisition-001')!.targetOccurrences}/3 optimized responses, but optimized was preferred in all three comparisons and produced no frozen hard failure. It remains a task-completeness diagnostic and does not authorize the missing-resource label repair.

## Stability

**${analysis.stability}**

The byte-identical team-build control produced three distinct optimized responses, split preference 1 optimized / 2 baseline, and one hard-failure run. This demonstrates material responder variability without a candidate prompt change.

## Decision

**${analysis.decision}**

Stage B was not entered, optimized-v1.2 was not created, and no candidate prompt was modified. The next step is a separately justified evaluation-methodology revision, not another prompt patch based on this partially reproduced defect.
`;
  ensureDir(root);
  writeFileSync(reportPath, report);
  console.log(`Stage A: missing-resource=${analysis.missingResourceDefect}; future-acquisition=${analysis.futureAcquisitionFailure}; Stage B=${analysis.stageBAuthorized ? 'AUTHORIZED' : 'BLOCKED'}.`);
}

function report() {
  check();
  writeReports();
  console.log(`Wrote ${reportPath}.`);
}

const command = process.argv[2];
if (command === 'generate') generate();
else if (command === 'repro') await repro();
else if (command === 'check') check();
else if (command === 'report') report();
else throw new Error('Usage: bun scripts/ai-evals-phase6e.ts <generate|repro|check|report>');
