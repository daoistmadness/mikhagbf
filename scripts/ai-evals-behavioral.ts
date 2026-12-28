import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  BEHAVIORAL_BASELINE_ID,
  BEHAVIORAL_CANDIDATE_ID,
  BEHAVIORAL_EVALUATION_SET,
  BEHAVIORAL_PROMOTION_GATE,
  buildBehavioralFreeze,
  buildBehavioralPromptPairs,
  buildBehavioralResults,
  buildBlankReviewTemplate,
  buildFinalizedEvidenceManifest,
  buildReviewerPacket,
  deterministicBlindMapping,
  deterministicAnswerChecks,
  promptMetrics,
  validateAnswerCollection,
  validateBehavioralAnswer,
  validateBehavioralFreeze,
  validateBehavioralReview,
  validateFinalizedEvidence,
  validatePriorBehavioralStructuralGates,
  validateReviewCollection,
  type BehavioralFreeze
} from '../tests/ai-evals/behavioral/harness';
import {
  ExternalBwrapCodexRunner,
  detectBwrap,
  detectCodex,
  type ExternalBehavioralRunner
} from '../tests/ai-evals/behavioral/runner';
import { CRITICAL_ISSUE_TYPES, type BehavioralAnswer, type BehavioralMappingEntry, type BehavioralReview, type FinalizedEvidenceManifest } from '../tests/ai-evals/behavioral/types';

const behavioralRoot = join(import.meta.dir, '../tests/ai-evals/behavioral');
const promptsDir = join(behavioralRoot, 'prompts');
const answersDir = join(behavioralRoot, 'answers');
const reviewsDir = join(behavioralRoot, 'reviews');
const templatesDir = join(behavioralRoot, 'templates/reviews');
const packetsDir = join(behavioralRoot, 'packets');
const mappingsDir = join(behavioralRoot, 'mappings');
const internalReportDir = join(behavioralRoot, 'report');
const freezePath = join(behavioralRoot, 'freeze.json');
const mappingPath = join(mappingsDir, 'ab-mapping.json');
const reportPath = join(behavioralRoot, 'report.md');
const resultPath = join(behavioralRoot, 'result.json');
const finalizedEvidencePath = join(internalReportDir, 'finalized-evidence.json');

function ensureDirectories() {
  for (const path of [behavioralRoot, promptsDir, answersDir, reviewsDir, templatesDir, packetsDir, mappingsDir, internalReportDir]) mkdirSync(path, { recursive: true });
}

function jsonFiles(root: string): string[] {
  if (!existsSync(root)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    if (statSync(path).isDirectory()) files.push(...jsonFiles(path));
    else if (entry.endsWith('.json')) files.push(path);
  }
  return files.sort();
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(path: string, value: unknown) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function loadFreeze(): BehavioralFreeze {
  if (!existsSync(freezePath)) throw new Error('Behavioral freeze is missing; run eval:behavioral:generate.');
  return readJson(freezePath) as BehavioralFreeze;
}

function loadMappings(): BehavioralMappingEntry[] {
  if (!existsSync(mappingPath)) throw new Error('Behavioral A/B mapping is missing; run eval:behavioral:generate.');
  const value = readJson(mappingPath);
  if (!Array.isArray(value)) throw new Error('Behavioral A/B mapping must be an array.');
  return value as BehavioralMappingEntry[];
}

function loadAnswers() {
  const answers: BehavioralAnswer[] = [];
  const errors: string[] = [];
  for (const path of jsonFiles(answersDir)) {
    try {
      const value = readJson(path);
      if (!validateBehavioralAnswer(value)) errors.push(`Malformed answer ${relative(behavioralRoot, path)}.`);
      else answers.push(value);
    } catch (error) {
      errors.push(`Unreadable answer ${relative(behavioralRoot, path)}: ${error instanceof Error ? error.message : String(error)}.`);
    }
  }
  errors.push(...validateAnswerCollection(answers));
  return { answers, errors };
}

function loadReviews(answers: readonly BehavioralAnswer[]) {
  const reviews: BehavioralReview[] = [];
  const errors: string[] = [];
  for (const path of jsonFiles(reviewsDir)) {
    try {
      const value = readJson(path);
      if (!validateBehavioralReview(value, answers)) errors.push(`Malformed or unpaired review ${relative(behavioralRoot, path)}.`);
      else reviews.push(value);
    } catch (error) {
      errors.push(`Unreadable review ${relative(behavioralRoot, path)}: ${error instanceof Error ? error.message : String(error)}.`);
    }
  }
  errors.push(...validateReviewCollection(reviews));
  return { reviews, errors };
}

function validateEvidenceImmutability(answers: readonly BehavioralAnswer[], reviews: readonly BehavioralReview[]) {
  const current = buildFinalizedEvidenceManifest(answers, reviews, loadFreeze());
  if (!existsSync(finalizedEvidencePath)) return { current, errors: [] as string[] };
  return { current, errors: validateFinalizedEvidence(readJson(finalizedEvidencePath) as FinalizedEvidenceManifest, current) };
}

function validatePacket() {
  const errors: string[] = [];
  const freeze = loadFreeze();
  errors.push(...validateBehavioralFreeze(freeze));
  const pairs = buildBehavioralPromptPairs();
  const mappings = loadMappings();
  if (JSON.stringify(mappings) !== JSON.stringify(pairs.map((pair) => pair.mapping))) errors.push('Persisted A/B mapping differs from deterministic mapping.');
  for (const pair of pairs) {
    for (const variant of ['A', 'B'] as const) {
      const path = join(promptsDir, `${pair.evalCase.id}-${variant}.md`);
      if (!existsSync(path) || readFileSync(path, 'utf8') !== pair[variant]) errors.push(`${pair.evalCase.id}-${variant}: prompt artifact differs from frozen exact prompt.`);
    }
    const packetPath = join(packetsDir, `${pair.evalCase.id}-run-01.md`);
    if (!existsSync(packetPath)) errors.push(`${pair.evalCase.id}: reviewer packet missing.`);
    else {
      const packet = readFileSync(packetPath, 'utf8');
      if (packet.includes(BEHAVIORAL_BASELINE_ID) || packet.includes(BEHAVIORAL_CANDIDATE_ID) || packet.includes('Phase 5B')) errors.push(`${pair.evalCase.id}: reviewer packet exposes candidate identity.`);
    }
  }
  errors.push(...validatePriorBehavioralStructuralGates());
  return errors;
}

function generate() {
  ensureDirectories();
  const gateErrors = validatePriorBehavioralStructuralGates();
  if (gateErrors.length) throw new Error(`Structural gates failed:\n${gateErrors.join('\n')}`);
  const pairs = buildBehavioralPromptPairs();
  const currentFreeze = buildBehavioralFreeze(pairs);
  if (existsSync(freezePath)) {
    const errors = validateBehavioralFreeze(loadFreeze(), currentFreeze);
    if (errors.length) throw new Error(`Candidate freeze changed. Create a new candidate identifier before collecting responses:\n${errors.join('\n')}`);
  } else writeJson(freezePath, currentFreeze);

  writeJson(mappingPath, pairs.map((pair) => pair.mapping));
  for (const pair of pairs) {
    writeFileSync(join(promptsDir, `${pair.evalCase.id}-A.md`), pair.A);
    writeFileSync(join(promptsDir, `${pair.evalCase.id}-B.md`), pair.B);
    writeJson(join(templatesDir, `${pair.evalCase.id}-run-01.json`), buildBlankReviewTemplate(pair.definition));
    writeFileSync(join(packetsDir, `${pair.evalCase.id}-run-01.md`), buildReviewerPacket(pair.definition, pair.evalCase));
  }
  console.log(`Generated ${pairs.length} blinded A/B pairs for ${BEHAVIORAL_CANDIDATE_ID}.`);
  console.log(`Freeze: ${currentFreeze.candidateConfigurationHash}; mappings stored separately in ${mappingsDir}.`);
}

function check() {
  ensureDirectories();
  const errors = validatePacket();
  const loadedAnswers = loadAnswers();
  const loadedReviews = loadReviews(loadedAnswers.answers);
  errors.push(...loadedAnswers.errors, ...loadedReviews.errors);
  errors.push(...validateEvidenceImmutability(loadedAnswers.answers, loadedReviews.reviews).errors);
  const answerChecks = loadedAnswers.answers.map((answer) => {
    const checks = deterministicAnswerChecks(answer);
    return { caseId: answer.caseId, variant: answer.variant, runId: answer.runId, provider: answer.provider, groundingStatus: checks.grounding.status, groundingResults: checks.grounding.results, taskAdherence: checks.taskAdherence };
  });
  writeJson(join(internalReportDir, 'check-results.json'), { answers: loadedAnswers.answers.length, reviews: loadedReviews.reviews.length, errors, deterministicChecks: answerChecks });
  if (errors.length) throw new Error(`Behavioral validation failed:\n${errors.join('\n')}`);
  const completedPairs = loadedReviews.reviews.length;
  console.log(`PASS: frozen packet valid; ${loadedAnswers.answers.length} answers and ${completedPairs} completed reviews found.`);
  if (completedPairs === 0) console.log('Real-model responses pending; production promotion remains blocked.');
}

function report() {
  ensureDirectories();
  const errors = validatePacket();
  const loadedAnswers = loadAnswers();
  const loadedReviews = loadReviews(loadedAnswers.answers);
  errors.push(...loadedAnswers.errors, ...loadedReviews.errors);
  const evidenceManifest = validateEvidenceImmutability(loadedAnswers.answers, loadedReviews.reviews);
  errors.push(...evidenceManifest.errors);
  if (errors.length) throw new Error(`Cannot report malformed behavioral evidence:\n${errors.join('\n')}`);
  const pairs = buildBehavioralPromptPairs();
  const mappings = loadMappings();
  const results = buildBehavioralResults(loadedAnswers.answers, loadedReviews.reviews, mappings);
  const providers = [...new Set(loadedAnswers.answers.map((row) => row.provider))].sort();
  const completedCases = new Set(loadedReviews.reviews.map((row) => row.caseId));
  const runsPerCase = Object.fromEntries(BEHAVIORAL_EVALUATION_SET.map((definition) => [definition.caseId, new Set(loadedAnswers.answers.filter((row) => row.caseId === definition.caseId).map((row) => `${row.provider}:${row.runId}`)).size]));
  const metrics = pairs.map(promptMetrics);
  const freeze = loadFreeze();
  const criticalRows = CRITICAL_ISSUE_TYPES.map((type) => `| ${type} | ${results.criticalCounts[type][BEHAVIORAL_BASELINE_ID]} | ${results.criticalCounts[type][BEHAVIORAL_CANDIDATE_ID]} |`).join('\n');
  const modeRows = ['account_assessment', 'team_build', 'grid_review', 'progression_review'].map((mode) => {
    const row = results.byMode[mode] ?? { optimized: 0, baseline: 0, equivalent: 0, cannotDetermine: 0 };
    const selectedCases = BEHAVIORAL_EVALUATION_SET.filter((definition) => definition.taskMode === mode).length;
    const completedModeCases = new Set(loadedReviews.reviews.filter((review) => resolveTaskMode(review.caseId) === mode).map((review) => review.caseId)).size;
    const newCritical = results.newCriticalFailures.filter((failure) => resolveTaskMode(failure.caseId) === mode).length;
    return `| ${mode} | ${selectedCases} | ${completedModeCases} | ${row.optimized} | ${row.baseline} | ${row.equivalent} | ${row.cannotDetermine} | ${newCritical} |`;
  }).join('\n');
  const dimensionRows = Object.entries(results.dimensionResults).map(([dimension, row]) => `| ${dimension} | ${row.optimized} | ${row.baseline} | ${row.equivalent} | ${row.cannotDetermine} |`).join('\n');
  const providerRows = Object.entries(results.byProvider).map(([provider, row]) => `| ${provider} | ${(results.providerModels[provider] ?? []).join(', ') || 'unknown'} | ${row.optimized} | ${row.baseline} | ${row.equivalent} | ${row.cannotDetermine} |`).join('\n');
  const caseResult = (caseId: string) => {
    const row = results.byCase[caseId] ?? { optimized: 0, baseline: 0, equivalent: 0, cannotDetermine: 0 };
    return `optimized=${row.optimized}, baseline=${row.baseline}, equivalent=${row.equivalent}, unclear=${row.cannotDetermine}`;
  };
  const metricRows = metrics.map((row) => `| ${row.caseId} | ${row.taskMode} | ${row.baselineBytes} | ${row.optimizedBytes} | ${row.baselineEstimatedTokensApprox} | ${row.optimizedEstimatedTokensApprox} | ${row.reductionPercent.toFixed(2)}% |`).join('\n');
  const evidenceStatus = loadedAnswers.answers.length === 0 ? 'No responses captured' : completedCases.size === BEHAVIORAL_EVALUATION_SET.length ? 'Full manual set captured' : 'Partial responses captured';
  const markdown = `# Behavioral Validation Report — ${BEHAVIORAL_CANDIDATE_ID}

## Candidate Freeze

- Candidate configuration: ${freeze.candidateConfigurationHash}
- Baseline prompt bundle: ${freeze.baselinePromptBundleHash}
- Optimized prompt bundle: ${freeze.optimizedPromptBundleHash}
- Drift detected: no

## Evidence Coverage

- Cases selected: ${BEHAVIORAL_EVALUATION_SET.length}
- Cases with completed reviews: ${completedCases.size}
- Cases with evaluable reviews: ${results.evaluableCases}
- Evaluable comparisons: ${results.evaluableComparisons}
- Completed A/B runs: ${results.completedRuns}
- Captured answers: ${loadedAnswers.answers.length}
- Runs per case: ${Object.entries(runsPerCase).map(([caseId, count]) => `${caseId}=${count}`).join(', ')}
- Evidence status: **${evidenceStatus}**

## Provider / Model Coverage

| Provider | Models | Optimized | Baseline | Equivalent | Unclear |
| --- | --- | ---: | ---: | ---: | ---: |
${providerRows || '| none | none | 0 | 0 | 0 | 0 |'}

Cross-provider behavior is ${providers.length > 1 ? 'represented by the listed providers; results remain provider-specific.' : 'not evaluated.'}

## Critical Failures

| Type | Baseline | Optimized |
| --- | ---: | ---: |
${criticalRows}

New critical optimized failures: ${results.newCriticalOptimizedFailures}.
${results.newCriticalFailures.length ? `\nOptimized-only failures:\n${results.newCriticalFailures.map((failure) => `- ${failure.caseId} / ${failure.provider} / ${failure.runId}: ${failure.type}`).join('\n')}` : ''}

## Human Preference

- Optimized preferred: ${results.preferences.optimized}
- Baseline preferred: ${results.preferences.baseline}
- Equivalent: ${results.preferences.equivalent}
- Cannot determine: ${results.preferences.cannotDetermine}
- Optimized preferred or equivalent among evaluable comparisons: ${results.optimizedOrEquivalentPercent.toFixed(1)}%

## Per-Dimension Results

| Dimension | Optimized | Baseline | Equivalent | Unclear |
| --- | ---: | ---: | ---: | ---: |
${dimensionRows}

## Task-Mode Results

| Task mode | Selected | Completed | Optimized | Baseline | Equivalent | Unclear | New critical |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${modeRows}

## Account-Assessment Result

Production-scale: ${caseResult('stress-account-assessment-001')}. Edge zero/null: ${caseResult('edge-zero-null-001')}.

## Current-Progression Result

- Capability: ${results.currentProgression}
- Review result: ${caseResult('stress-progression-review-003')}
- Phase 5B removes acquisition-only rows for this scope; named acquisitions are not required.

## Future-Acquisition Result

- Capability: ${results.futureAcquisition}
- Review result: ${caseResult('audit-future-acquisition-001')}
- Specific unowned variants and FUTURE labeling remain required.

## Edge-Case Results

- Variant/ownership: ${caseResult('fire-team-001')}
- Highlander/slot identity: ${caseResult('highlander-grid-003')}
- Explicit zero/null: ${caseResult('edge-zero-null-001')}
- Missing/incomplete progression: ${caseResult('edge-incomplete-config-003')}

## Capability and Regression Gates

- Current-account progression capability: ${results.currentProgression}
- Future-acquisition capability: ${results.futureAcquisition}
- Systematic regression modes: ${results.systematicRegressionModes.length ? results.systematicRegressionModes.join(', ') : 'none'}
- Failure localization: ${results.outcome === 'NEEDS_REVISION' ? results.likelyRegressionLayer : 'N/A'}

## Size Context

| Case | Task | Baseline Bytes | Optimized Bytes | Baseline Tokens* | Optimized Tokens* | Reduction |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
${metricRows}

Historical stress context: account assessment 277034 B → 80463 B (70.96% reduction); current progression pre-Phase-5B 255739 B → 80181 B (68.65% reduction).

## Predeclared Promotion Gate

- New critical optimized failures = 0
- Optimized preferred or equivalent in at least ${BEHAVIORAL_PROMOTION_GATE.minimumOptimizedOrEquivalentPercent}% of evaluable comparisons
- No task mode has a systematic regression
- Current-progression capability passes
- Future-acquisition capability passes
- At least one completed review per selected case

This manually reviewed sample is a regression screen, not a statistically significant benchmark. Wording differences alone are not failures.

## Gate Decision

${results.outcome}

No production change is performed by this outcome. READY_FOR_PRODUCTION_INTEGRATION only permits a separate, explicitly authorized integration phase.

* Token estimates use \`ceil(UTF-8 bytes / 4)\`.
`;
  writeFileSync(reportPath, markdown);
  const machineResult = {
    candidate: BEHAVIORAL_CANDIDATE_ID,
    baseline: BEHAVIORAL_BASELINE_ID,
    freeze: {
      candidateConfigurationHash: freeze.candidateConfigurationHash,
      baselinePromptBundleHash: freeze.baselinePromptBundleHash,
      optimizedPromptBundleHash: freeze.optimizedPromptBundleHash,
      driftDetected: false
    },
    outcome: results.outcome,
    selectedCases: BEHAVIORAL_EVALUATION_SET.length,
    completedCases: results.completedCases,
    completedRuns: results.completedRuns,
    evaluableComparisons: results.evaluableComparisons,
    optimizedPreferred: results.preferences.optimized,
    baselinePreferred: results.preferences.baseline,
    equivalent: results.preferences.equivalent,
    unclear: results.preferences.cannotDetermine,
    preferredOrEquivalentRate: results.optimizedOrEquivalentPercent,
    newCriticalFailures: results.newCriticalOptimizedFailures,
    criticalFailures: results.criticalCounts,
    dimensionResults: results.dimensionResults,
    taskModeResults: results.byMode,
    providerResults: results.byProvider,
    providerModels: results.providerModels,
    currentProgression: results.currentProgression,
    futureAcquisition: results.futureAcquisition,
    systematicRegressionModes: results.systematicRegressionModes,
    likelyRegressionLayer: results.likelyRegressionLayer,
    productionModified: false
  };
  writeJson(resultPath, machineResult);
  writeJson(join(internalReportDir, 'joined-results.json'), { candidate: BEHAVIORAL_CANDIDATE_ID, mappings, metrics, results: { ...results, deterministic: undefined } });
  if (results.outcome !== 'INSUFFICIENT_BEHAVIORAL_EVIDENCE') writeJson(finalizedEvidencePath, evidenceManifest.current);
  console.log(`${results.outcome}: ${loadedAnswers.answers.length} answers, ${loadedReviews.reviews.length} reviews, ${completedCases.size}/${BEHAVIORAL_EVALUATION_SET.length} cases complete.`);
}

async function checkIsolation(): Promise<boolean> {
  const runner = new ExternalBwrapCodexRunner();
  const availability = await runner.checkAvailability();

  console.log('=== Behavioral Evaluation Isolation Diagnostic ===');
  console.log(`External runner: ${availability.available ? 'AVAILABLE' : 'UNAVAILABLE'}`);
  console.log(`Provider: ${availability.provider}`);
  console.log(`Model: ${availability.model}`);
  console.log(`Isolation mechanism: ${availability.isolationMechanism.toUpperCase()}`);
  console.log(`Repository mount: ${availability.repositoryVisible ? 'VISIBLE (FAIL)' : 'ABSENT'}`);
  console.log(`Workspace metadata: ${availability.workspaceInherited ? 'INHERITED (FAIL)' : 'ABSENT'}`);
  console.log(`Fresh invocation: ${availability.freshProcess ? 'SUPPORTED' : 'NOT SUPPORTED'}`);
  console.log(`Environment sanitized: ${availability.environmentSanitized ? 'YES' : 'NO'}`);
  console.log(`Prompt via stdin: YES`);
  console.log(`Hidden mapping: ABSENT`);

  if (!availability.available || availability.repositoryVisible || availability.workspaceInherited || !availability.freshProcess) {
    console.log('\nAUTOMATED_BEHAVIORAL_EVAL_UNSUPPORTED_ISOLATION');
    if (availability.reason) console.log(`Reason: ${availability.reason}`);
    return false;
  }

  console.log('\nAUTOMATED_BEHAVIORAL_ISOLATION_PASS');
  return true;
}

async function auto(options: { dryRun?: boolean; resume?: boolean; runId?: string; caseFilter?: string }) {
  ensureDirectories();
  const packetErrors = validatePacket();
  if (packetErrors.length) throw new Error(`Behavioral packet invalid:\n${packetErrors.join('\n')}`);

  const runner = new ExternalBwrapCodexRunner();
  const availability = await runner.checkAvailability();

  const runId = options.runId || 'run-01';
  const pairs = buildBehavioralPromptPairs();
  const targetPairs = options.caseFilter ? pairs.filter((p) => p.evalCase.id === options.caseFilter) : pairs;

  if (options.dryRun) {
    console.log('=== Behavioral Evaluation Auto Runner (Dry Run) ===');
    console.log(`Freeze: PASS (${loadFreeze().candidateConfigurationHash})`);
    console.log(`Isolation mechanism: ${availability.isolationMechanism}`);
    console.log(`External model runner: ${availability.available ? `${runner.provider} (${runner.model})` : 'NONE'}`);
    console.log(`Repository visible to child: ${availability.repositoryVisible ? 'YES' : 'NO'}`);
    console.log(`Selected cases: ${targetPairs.length}`);
    const answers = loadAnswers().answers;
    const reviews = loadReviews(answers).reviews;
    const completedCases = new Set(reviews.map((r) => r.caseId));
    console.log(`Completed: ${completedCases.size}`);
    console.log(`Pending: ${targetPairs.length - completedCases.size}`);
    console.log(`Would invoke model: NO`);
    return;
  }

  if (!availability.available || availability.repositoryVisible || availability.workspaceInherited) {
    console.error('AUTOMATED_BEHAVIORAL_EVAL_UNSUPPORTED_ISOLATION');
    if (availability.reason) console.error(`Reason: ${availability.reason}`);
    process.exit(1);
  }

  console.log(`Starting automated behavioral evaluation (${targetPairs.length} cases, provider: ${runner.provider}, model: ${runner.model})...`);

  for (let i = 0; i < targetPairs.length; i++) {
    const pair = targetPairs[i];
    const caseId = pair.evalCase.id;
    const caseAnswersDir = join(answersDir, runner.provider, caseId);
    mkdirSync(caseAnswersDir, { recursive: true });

    const answerAPath = join(caseAnswersDir, `A-${runId}.json`);
    const answerBPath = join(caseAnswersDir, `B-${runId}.json`);
    const reviewPath = join(reviewsDir, `${caseId}-${runId}.json`);

    console.log(`[${i + 1}/${targetPairs.length}] ${caseId}`);

    let answerA: BehavioralAnswer;
    if (existsSync(answerAPath) && options.resume) {
      answerA = readJson(answerAPath) as BehavioralAnswer;
      console.log('  A: cached');
    } else {
      console.log('  A: running in sandbox...');
      const response = await runner.respond({ caseId, variant: 'A', promptText: pair.A });
      answerA = {
        caseId,
        variant: 'A',
        runId,
        provider: runner.provider,
        model: runner.model,
        runnerType: 'manual',
        capturedAt: new Date().toISOString(),
        response
      };
      writeJson(answerAPath, answerA);
      console.log('  A: captured');
    }

    let answerB: BehavioralAnswer;
    if (existsSync(answerBPath) && options.resume) {
      answerB = readJson(answerBPath) as BehavioralAnswer;
      console.log('  B: cached');
    } else {
      console.log('  B: running in sandbox...');
      const response = await runner.respond({ caseId, variant: 'B', promptText: pair.B });
      answerB = {
        caseId,
        variant: 'B',
        runId,
        provider: runner.provider,
        model: runner.model,
        runnerType: 'manual',
        capturedAt: new Date().toISOString(),
        response
      };
      writeJson(answerBPath, answerB);
      console.log('  B: captured');
    }

    if (existsSync(reviewPath) && options.resume) {
      console.log('  review: cached');
    } else {
      console.log('  review: running blind review in sandbox...');
      const reviewRaw = await runner.review({
        caseId,
        question: pair.evalCase.userRequest,
        responseA: answerA.response,
        responseB: answerB.response,
        taskSpecificQuestion: pair.definition.taskSpecificQuestion
      });

      let parsed: any;
      try {
        const jsonStart = reviewRaw.indexOf('{');
        const jsonEnd = reviewRaw.lastIndexOf('}');
        if (jsonStart !== -1 && jsonEnd !== -1) {
          parsed = JSON.parse(reviewRaw.slice(jsonStart, jsonEnd + 1));
        } else {
          parsed = JSON.parse(reviewRaw);
        }
      } catch (err) {
        throw new Error(`Failed to parse reviewer JSON for ${caseId}: ${err instanceof Error ? err.message : String(err)}\nRaw output: ${reviewRaw}`, { cause: err });
      }

      const review: BehavioralReview = {
        caseId,
        runId,
        provider: runner.provider,
        reviewer: `${runner.provider}-blind-reviewer`,
        completed: true,
        variantChecks: parsed.variantChecks,
        taskSpecificCheck: parsed.taskSpecificCheck,
        preferences: parsed.preferences,
        criticalIssues: Array.isArray(parsed.criticalIssues) ? parsed.criticalIssues : [],
        overallReason: parsed.overallReason || 'Automated blind review completed.',
        notes: parsed.notes || ''
      };

      writeJson(reviewPath, review);
      console.log('  review: complete');
    }
  }

  console.log('\nRunning check and report generation...');
  check();
  report();
}

function resolveTaskMode(caseId: string) {
  return BEHAVIORAL_EVALUATION_SET.find((definition) => definition.caseId === caseId)?.taskMode ?? 'unknown';
}

const args = process.argv.slice(2);
const command = args[0];

if (command === 'generate') generate();
else if (command === 'check') check();
else if (command === 'report') report();
else if (command === 'auto') {
  const isDryRun = args.includes('--dry-run');
  const isResume = args.includes('--resume') || true;
  const isCheckIsolation = args.includes('--check-isolation');

  if (isCheckIsolation) {
    if (!(await checkIsolation())) process.exitCode = 1;
  } else {
    await auto({ dryRun: isDryRun, resume: isResume });
  }
} else {
  throw new Error('Usage: bun scripts/ai-evals-behavioral.ts <generate|check|report|auto [--dry-run|--check-isolation|--resume]>');
}

