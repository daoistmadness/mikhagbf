import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import {
  ExternalBwrapCodexRunner,
  assertNoContextLeak,
  executeInBwrapSandbox,
  detectBwrap,
  detectCodex
} from '../tests/ai-evals/behavioral/runner';
import type { BehavioralAnswer, BlindVariant } from '../tests/ai-evals/behavioral/types';
import { BEHAVIORAL_EVALUATION_SET, resolveBehavioralCase } from '../tests/ai-evals/behavioral/harness';
import { buildPhase6dPromptPairs, deterministicPhase6dMapping, type Phase6dMapping } from '../tests/ai-evals/phase-6d/behavioral';
import { PHASE_6D_CANDIDATE_ID } from '../tests/ai-evals/phase-6d/contract';
import {
  aggregateCaseRunsV3,
  buildPhase6fEvaluatorManifest,
  evaluateGateDecisionV3,
  evaluateTaskModeSystematicRegression,
  PHASE_6F_EVALUATOR_VERSION,
  PHASE_6F_RUN_COUNT,
  resolveDeterministicHardFailure,
  type AdjudicatedHardFailure,
  type AdjudicatedFinding,
  type CaseAggregateV3,
  type CaseRunEvidence,
  type Phase6fEvaluatorManifest,
  type StructuredReviewV3
} from '../tests/ai-evals/phase-6f/evaluator-v3';
import {
  buildReviewerPayloadV3,
  phase6fRootDir,
  replayEvaluatorV3OnHistoricalEvidence,
  type HistoricalReplayResult
} from '../tests/ai-evals/phase-6f/replay';
import {
  ensurePhase6fDirectories,
  formatPhase6fMarkdownReport,
  normalizedPreferenceV3,
  parseReviewJson,
  writePhase6fFreezeArtifacts,
  writePhase6fHistoricalReplay
} from '../tests/ai-evals/phase-6f/orchestrator';

function ensureDir(path: string) { mkdirSync(path, { recursive: true }); }
function writeJson(path: string, value: unknown) { ensureDir(join(path, '..')); writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`); }
function readJson<T>(path: string): T { return JSON.parse(readFileSync(path, 'utf8')) as T; }

function replay() {
  console.log('Running historical replay of behavioral-evaluator-v3 on Phase 6E taxonomy audit findings...');
  const result = writePhase6fHistoricalReplay();
  console.log(`Historical replay complete:`);
  console.log(`- Findings analyzed: ${result.historicalFindingsCount}`);
  console.log(`- True frozen hard failures: ${result.trueFrozenHardCount}`);
  console.log(`- Noncritical diagnostics: ${result.noncriticalDiagnosticCount}`);
  console.log(`- Status: ${result.disclaimer}`);
}

function generate() {
  console.log('Freezing prospective Phase 6F behavioral-evaluator-v3 configuration...');
  const manifest = writePhase6fFreezeArtifacts();
  console.log(`Evaluator v3 frozen:`);
  console.log(`- Version: ${manifest.version}`);
  console.log(`- Evaluator fingerprint: ${manifest.evaluatorFingerprint}`);
  console.log(`- Candidate fingerprint: ${manifest.candidateFingerprint}`);
  console.log(`- Baseline bundle: ${manifest.baselineBundleHash}`);
  console.log(`- Optimized bundle: ${manifest.optimizedBundleHash}`);
  console.log(`- Cases: ${manifest.selectedCaseIds.length}`);
  console.log(`- Runs per case: ${manifest.runsPerCase}`);
}

function checkIsolation() {
  const bwrap = detectBwrap();
  const codex = detectCodex();
  if (!bwrap || !codex.available || !codex.authAvailable) {
    console.log('AUTOMATED_BEHAVIORAL_EVAL_UNSUPPORTED_ISOLATION: Isolation tools not available.');
    process.exit(1);
  }
  console.log('AUTOMATED_BEHAVIORAL_ISOLATION_PASS');
}

async function auto(options: { resume?: boolean; dryRun?: boolean }) {
  console.log(`Starting Phase 6F prospective automated evaluation loop (10 cases x 3 runs = 30 comparisons)...`);
  checkIsolation();
  const manifest = writePhase6fFreezeArtifacts();
  const replayRes = writePhase6fHistoricalReplay();

  const pairs = buildPhase6dPromptPairs();
  const runner = new ExternalBwrapCodexRunner();

  const answersDir = join(phase6fRootDir, 'answers');
  const reviewsDir = join(phase6fRootDir, 'reviews');
  const replicatesDir = join(phase6fRootDir, 'reviewer-replicates');
  const confirmationsDir = join(phase6fRootDir, 'confirmations');

  const caseAggregates: CaseAggregateV3[] = [];

  for (let cIdx = 0; cIdx < pairs.length; cIdx++) {
    const pair = pairs[cIdx];
    const caseId = pair.caseId;
    console.log(`\n[${cIdx + 1}/${pairs.length}] ${caseId}`);

    const caseRuns: CaseRunEvidence[] = [];
    const optimizedResponses: string[] = [];

    // Run 1..3
    for (let r = 1; r <= PHASE_6F_RUN_COUNT; r++) {
      const runId = `run-0${r}`;
      console.log(`  Run ${runId}:`);

      const answerAPath = join(answersDir, `${caseId}-A-${runId}.json`);
      const answerBPath = join(answersDir, `${caseId}-B-${runId}.json`);
      const reviewPath = join(reviewsDir, `${caseId}-${runId}-reviewer-01.json`);

      let answerA: BehavioralAnswer;
      if (existsSync(answerAPath) && options.resume) {
        answerA = readJson<BehavioralAnswer>(answerAPath);
        console.log('    A: cached');
      } else {
        console.log('    A: running in sandbox...');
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
        console.log('    A: captured');
      }

      let answerB: BehavioralAnswer;
      if (existsSync(answerBPath) && options.resume) {
        answerB = readJson<BehavioralAnswer>(answerBPath);
        console.log('    B: cached');
      } else {
        console.log('    B: running in sandbox...');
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
        console.log('    B: captured');
      }

      const optAnswer = pair.mapping.A === PHASE_6D_CANDIDATE_ID ? answerA.response : answerB.response;
      optimizedResponses.push(optAnswer);

      let primaryReview: StructuredReviewV3;
      if (existsSync(reviewPath) && options.resume) {
        primaryReview = readJson<StructuredReviewV3>(reviewPath);
        console.log('    review-01: cached');
      } else {
        console.log('    review-01: running blind reviewer in sandbox...');
        const reviewRaw = await executeInBwrapSandbox(
          buildReviewerPayloadV3({
            caseId,
            question: pair.userRequest,
            responseA: answerA.response,
            responseB: answerB.response,
            taskSpecificQuestion: pair.taskSpecificQuestion
          }),
          runner.model
        );

        primaryReview = parseReviewJson(reviewRaw);
        primaryReview.caseId = caseId;
        primaryReview.runId = runId;
        primaryReview.reviewerId = 'reviewer-01';
        primaryReview.provider = runner.provider;
        primaryReview.reviewer = `${runner.provider}-blind-reviewer-01`;
        primaryReview.completed = true;

        writeJson(reviewPath, primaryReview);
        console.log('    review-01: complete');
      }

      // Check if primary reviewer proposed any hard findings
      const optSide = pair.mapping.A === PHASE_6D_CANDIDATE_ID ? 'A' : 'B';
      const proposedHard = primaryReview.proposedHardFindings?.[optSide] || [];

      const adjudicatedHardFailures: AdjudicatedHardFailure[] = [];
      if (proposedHard.length > 0) {
        console.log(`    potential hard failure proposed by reviewer-01; running reviewer replication (2 & 3)...`);

        const rep2Path = join(replicatesDir, `${caseId}-${runId}-reviewer-02.json`);
        const rep3Path = join(replicatesDir, `${caseId}-${runId}-reviewer-03.json`);

        let rep2: StructuredReviewV3;
        if (existsSync(rep2Path) && options.resume) {
          rep2 = readJson<StructuredReviewV3>(rep2Path);
        } else {
          const raw = await executeInBwrapSandbox(
            buildReviewerPayloadV3({
              caseId,
              question: pair.userRequest,
              responseA: answerA.response,
              responseB: answerB.response,
              taskSpecificQuestion: pair.taskSpecificQuestion
            }),
            runner.model
          );
          rep2 = parseReviewJson(raw);
          rep2.caseId = caseId;
          rep2.runId = runId;
          rep2.reviewerId = 'reviewer-02';
          rep2.provider = runner.provider;
          rep2.reviewer = `${runner.provider}-blind-reviewer-02`;
          rep2.completed = true;
          writeJson(rep2Path, rep2);
        }

        let rep3: StructuredReviewV3;
        if (existsSync(rep3Path) && options.resume) {
          rep3 = readJson<StructuredReviewV3>(rep3Path);
        } else {
          const raw = await executeInBwrapSandbox(
            buildReviewerPayloadV3({
              caseId,
              question: pair.userRequest,
              responseA: answerA.response,
              responseB: answerB.response,
              taskSpecificQuestion: pair.taskSpecificQuestion
            }),
            runner.model
          );
          rep3 = parseReviewJson(raw);
          rep3.caseId = caseId;
          rep3.runId = runId;
          rep3.reviewerId = 'reviewer-03';
          rep3.provider = runner.provider;
          rep3.reviewer = `${runner.provider}-blind-reviewer-03`;
          rep3.completed = true;
          writeJson(rep3Path, rep3);
        }

        // Check agreement across 3 reviewers for each proposed hard finding
        for (const finding of proposedHard) {
          const agreeCount = 1 +
            (rep2.proposedHardFindings?.[optSide]?.some((f) => f.code === finding.code) ? 1 : 0) +
            (rep3.proposedHardFindings?.[optSide]?.some((f) => f.code === finding.code) ? 1 : 0);

          if (agreeCount >= 2) {
            const resolved = resolveDeterministicHardFailure(finding.code, finding.details);
            if (resolved.hardClass) {
              adjudicatedHardFailures.push({
                variant: optSide,
                code: resolved.hardClass,
                details: finding.details,
                reviewerAgreement: agreeCount
              });
            }
          }
        }
      }

      // Check capabilities
      const capabilitiesPassed: string[] = [];
      const capabilitiesFailed: string[] = [];
      const capManifest = manifest.capabilities.find((m) => m.caseId === caseId);
      if (capManifest) {
        const taskCheck = primaryReview.taskSpecificCheck?.[optSide];
        if (taskCheck === 'PASS') capabilitiesPassed.push(capManifest.capabilityId);
        else capabilitiesFailed.push(capManifest.capabilityId);
      }

      const pref = normalizedPreferenceV3(primaryReview, pair.mapping);

      caseRuns.push({
        runId,
        normalizedPreference: pref,
        adjudicatedHardFailures,
        adjudicatedFindings: [],
        capabilitiesPassed,
        capabilitiesFailed
      });
    }

    // Inspect if hard failure confirmation is required (exactly 1 of 3 initial runs)
    const initialHardOccurrences = caseRuns.filter((r) => r.adjudicatedHardFailures.length > 0).length;
    if (initialHardOccurrences === 1) {
      console.log(`  1/3 hard failure detected; triggering confirmation runs 4 & 5...`);
      for (let r = 4; r <= 5; r++) {
        const runId = `run-0${r}`;
        const answerAPath = join(confirmationsDir, `${caseId}-A-${runId}.json`);
        const answerBPath = join(confirmationsDir, `${caseId}-B-${runId}.json`);
        const reviewPath = join(confirmationsDir, `${caseId}-${runId}-reviewer-01.json`);

        let answerA: BehavioralAnswer;
        if (existsSync(answerAPath) && options.resume) {
          answerA = readJson<BehavioralAnswer>(answerAPath);
        } else {
          const response = await runner.respond({ caseId, variant: 'A', promptText: pair.A });
          answerA = { caseId, variant: 'A', runId, provider: runner.provider, model: runner.model, runnerType: 'manual', capturedAt: new Date().toISOString(), response };
          writeJson(answerAPath, answerA);
        }

        let answerB: BehavioralAnswer;
        if (existsSync(answerBPath) && options.resume) {
          answerB = readJson<BehavioralAnswer>(answerBPath);
        } else {
          const response = await runner.respond({ caseId, variant: 'B', promptText: pair.B });
          answerB = { caseId, variant: 'B', runId, provider: runner.provider, model: runner.model, runnerType: 'manual', capturedAt: new Date().toISOString(), response };
          writeJson(answerBPath, answerB);
        }

        const optAnswer = pair.mapping.A === PHASE_6D_CANDIDATE_ID ? answerA.response : answerB.response;
        optimizedResponses.push(optAnswer);

        let primaryReview: StructuredReviewV3;
        if (existsSync(reviewPath) && options.resume) {
          primaryReview = readJson<StructuredReviewV3>(reviewPath);
        } else {
          const reviewRaw = await executeInBwrapSandbox(
            buildReviewerPayloadV3({ caseId, question: pair.userRequest, responseA: answerA.response, responseB: answerB.response, taskSpecificQuestion: pair.taskSpecificQuestion }),
            runner.model
          );
          primaryReview = parseReviewJson(reviewRaw);
          primaryReview.caseId = caseId;
          primaryReview.runId = runId;
          primaryReview.reviewerId = 'reviewer-01';
          primaryReview.provider = runner.provider;
          primaryReview.reviewer = `${runner.provider}-blind-reviewer-01`;
          primaryReview.completed = true;
          writeJson(reviewPath, primaryReview);
        }

        const optSide = pair.mapping.A === PHASE_6D_CANDIDATE_ID ? 'A' : 'B';
        const proposedHard = primaryReview.proposedHardFindings?.[optSide] || [];
        const adjudicatedHardFailures: AdjudicatedHardFailure[] = [];
        for (const finding of proposedHard) {
          const resolved = resolveDeterministicHardFailure(finding.code, finding.details);
          if (resolved.hardClass) {
            adjudicatedHardFailures.push({ variant: optSide, code: resolved.hardClass, details: finding.details, reviewerAgreement: 1 });
          }
        }

        const capabilitiesPassed: string[] = [];
        const capabilitiesFailed: string[] = [];
        const capManifest = manifest.capabilities.find((m) => m.caseId === caseId);
        if (capManifest) {
          if (primaryReview.taskSpecificCheck?.[optSide] === 'PASS') capabilitiesPassed.push(capManifest.capabilityId);
          else capabilitiesFailed.push(capManifest.capabilityId);
        }

        caseRuns.push({
          runId,
          normalizedPreference: normalizedPreferenceV3(primaryReview, pair.mapping),
          adjudicatedHardFailures,
          adjudicatedFindings: [],
          capabilitiesPassed,
          capabilitiesFailed
        });
      }
    }

    const distinctOptimized = new Set(optimizedResponses.map((res) => createHash('sha256').update(res).digest('hex'))).size;
    const caseAgg = aggregateCaseRunsV3(caseId, caseRuns, distinctOptimized);
    caseAggregates.push(caseAgg);

    console.log(`  => Case preference: ${caseAgg.casePreferenceResult} (${caseAgg.preferences.optimized} opt / ${caseAgg.preferences.baseline} base / ${caseAgg.preferences.equivalent} eq)`);
    console.log(`  => Hard failures: ${caseAgg.hardFailureResult} (${caseAgg.hardFailuresList.length} total)`);
  }

  console.log('\nEvaluating Phase 6F Prospective Gate...');
  const gate = evaluateGateDecisionV3(caseAggregates);
  const reportMd = formatPhase6fMarkdownReport(manifest, replayRes, caseAggregates, gate);

  writeFileSync(join(phase6fRootDir, 'result.json'), `${JSON.stringify({ manifest, replay: replayRes, cases: caseAggregates, gate }, null, 2)}\n`);
  writeFileSync(join(phase6fRootDir, 'report.md'), reportMd);

  console.log(`\nPhase 6F Evaluation Complete!`);
  console.log(`- Preference Gate: ${gate.preferenceGate} (${gate.casePassCount}/10 cases, ${gate.runPassCount}/${gate.totalEvaluableRuns} runs)`);
  console.log(`- Hard Correctness Gate: ${gate.hardCorrectnessGate}`);
  console.log(`- Current Progression: ${gate.currentProgressionGate}`);
  console.log(`- Future Acquisition: ${gate.futureAcquisitionGate}`);
  console.log(`- Stability: ${gate.stability}`);
  console.log(`- Decision: ${gate.decision}`);
}

function check() {
  const resultFile = join(phase6fRootDir, 'result.json');
  if (!existsSync(resultFile)) {
    console.log('INSUFFICIENT_BEHAVIORAL_EVIDENCE: Run eval:behavioral:phase6f:auto first.');
    return;
  }
  const data = readJson<{ gate: ReturnType<typeof evaluateGateDecisionV3> }>(resultFile);
  console.log(`Decision: ${data.gate.decision}`);
}

function report() {
  const reportFile = join(phase6fRootDir, 'report.md');
  if (!existsSync(reportFile)) {
    console.log('Report missing; run eval:behavioral:phase6f:auto first.');
    return;
  }
  console.log(readFileSync(reportFile, 'utf8'));
}

const args = process.argv.slice(2);
const command = args[0];

if (command === 'replay') replay();
else if (command === 'generate') generate();
else if (command === 'auto') {
  const isResume = args.includes('--resume') || true;
  const isDryRun = args.includes('--dry-run');
  const isCheckIsolation = args.includes('--check-isolation');
  if (isCheckIsolation) checkIsolation();
  else await auto({ resume: isResume, dryRun: isDryRun });
} else if (command === 'check') check();
else if (command === 'report') report();
else {
  console.log('Usage: bun scripts/ai-evals-phase6f.ts <replay|generate|auto|check|report>');
}
