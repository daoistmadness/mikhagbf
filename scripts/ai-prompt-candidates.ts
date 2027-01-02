import { evaluationCases } from '../tests/ai-evals/cases/cases';
import { evaluationFixtures } from '../tests/ai-evals/fixtures/sanitized-accounts';
import { resolveBehavioralCase, BEHAVIORAL_EVALUATION_SET } from '../tests/ai-evals/behavioral/harness';
import {
  AI_PROMPT_CANDIDATE_REGISTRY,
  generatePromptForCase,
  resolveAiPromptCandidate,
  resolveRuntimeCandidate
} from '../app/lib/prompt-candidates';
import { buildPhase6dPromptPairs } from '../tests/ai-evals/phase-6d/behavioral';
import { buildPhase6dCandidatePrompt } from '../tests/ai-evals/phase-6d/contract';
import { buildEvaluationPrompt } from '../tests/ai-evals/harness';

export function assertFullPromptParity(caseCount: number, optimizedPass: number, baselinePass: number) {
  if (caseCount !== 18 || optimizedPass !== 18 || baselinePass !== 18) {
    throw new Error(`Full evaluation suite parity requires 18/18 optimized and baseline matches; got ${optimizedPass}/${caseCount} optimized and ${baselinePass}/${caseCount} baseline.`);
  }
}

function compare(caseId: string) {
  const evalCase = evaluationCases.find((c) => c.id === caseId) || resolveBehavioralCase(caseId);
  const account = evaluationFixtures[evalCase.fixture];
  if (!account) throw new Error(`Fixture ${evalCase.fixture} not found.`);

  const baseline = generatePromptForCase(evalCase, account, { candidate: 'baseline-full-v1' });
  const optimized = generatePromptForCase(evalCase, account, { candidate: 'optimized-v1.1' });

  const reduction = ((1 - optimized.byteLength / baseline.byteLength) * 100).toFixed(1);

  console.log(`\n========================================`);
  console.log(`Case: ${caseId} (${evalCase.taskMode})`);
  console.log(`Fixture: ${evalCase.fixture}`);
  console.log(`----------------------------------------`);
  console.log(`Baseline Bytes:  ${baseline.byteLength.toLocaleString()}`);
  console.log(`Optimized Bytes: ${optimized.byteLength.toLocaleString()} (-${reduction}%)`);
  console.log(`Baseline Hash:   ${baseline.promptSha256}`);
  console.log(`Optimized Hash:  ${optimized.promptSha256}`);
  console.log(`========================================\n`);
}

function integrationCheck() {
  console.log('Running AI Prompt Candidate Evaluation Check (Phase 7B)...');

  // 1. Evaluation default is optimized-v1.1; this is not a production default.
  const defaultCand = resolveAiPromptCandidate();
  if (defaultCand !== 'optimized-v1.1') {
    throw new Error(`Phase 7B: Evaluation default must be optimized-v1.1, got: ${defaultCand}`);
  }

  // 2. Production resolution (no env override) -> safe baseline.
  const runtimeCand = resolveRuntimeCandidate();
  if (runtimeCand !== 'baseline-full-v1') {
    throw new Error(`Phase 7B: Production resolver must return baseline-full-v1, got: ${runtimeCand}`);
  }

  // 3. Rollback candidate is available and runtime-selectable
  const rollbackCand = resolveRuntimeCandidate('baseline-full-v1');
  if (rollbackCand !== 'baseline-full-v1') {
    throw new Error(`Phase 7B: Baseline rollback must resolve, got: ${rollbackCand}`);
  }

  // 4. Explicit evaluation-only candidate fails closed in production.
  const evaluationOnlyFallback = resolveRuntimeCandidate('optimized-v1.1');
  if (evaluationOnlyFallback !== 'baseline-full-v1') {
    throw new Error(`Phase 7B: Evaluation-only candidate must fail closed to baseline-full-v1, got: ${evaluationOnlyFallback}`);
  }

  // 5. Invalid env value fails closed to baseline.
  const invalidFallback = resolveRuntimeCandidate('garbage-candidate');
  if (invalidFallback !== 'baseline-full-v1') {
    throw new Error(`Phase 7B: Invalid env value must fail closed to baseline-full-v1, got: ${invalidFallback}`);
  }

  // 6. Behavioral gate is still INSUFFICIENT (not falsified by evaluation waiver).
  const optDescriptor = AI_PROMPT_CANDIDATE_REGISTRY['optimized-v1.1'];
  if (optDescriptor.behavioralGate !== 'INSUFFICIENT_BEHAVIORAL_EVIDENCE') {
    throw new Error(`Phase 7B: Behavioral gate must remain INSUFFICIENT_BEHAVIORAL_EVIDENCE, got: ${optDescriptor.behavioralGate}`);
  }
  if (optDescriptor.promotionAuthorization !== 'OPERATOR_EVALUATION_WAIVER') {
    throw new Error(`Phase 7B: Evaluation authorization must be OPERATOR_EVALUATION_WAIVER, got: ${optDescriptor.promotionAuthorization}`);
  }

  // 7. Behavioral 10/10 parity check — evaluation default generates optimized.
  const pairs = buildPhase6dPromptPairs();
  let behavioralPass = 0;
  for (const bCase of BEHAVIORAL_EVALUATION_SET) {
    const evalCase = resolveBehavioralCase(bCase.caseId);
    const account = evaluationFixtures[evalCase.fixture];
    const pair = pairs.find((p) => p.caseId === bCase.caseId)!;

    // Evaluation default path (no override) — must produce optimized.
    const defaultGen = generatePromptForCase(evalCase, account);
    if (defaultGen.candidateId !== 'optimized-v1.1') {
      throw new Error(`Phase 7B: Default generation must use optimized-v1.1 for case ${bCase.caseId}`);
    }
    if (defaultGen.prompt !== pair.optimizedPrompt) {
      throw new Error(`INTEGRATION_CANDIDATE_DRIFT in behavioral case (default path): ${bCase.caseId}`);
    }
    behavioralPass++;
  }

  // 8. Full 18/18 parity check — evaluation default and baseline comparison path.
  let fullSuitePass = 0;
  let baselineDrift = 0;
  let optimizedSuitePass = 0;
  for (const evalCase of evaluationCases) {
    const account = evaluationFixtures[evalCase.fixture];
    const defaultGen = generatePromptForCase(evalCase, account);
    const rollbackGen = generatePromptForCase(evalCase, account, { candidate: 'baseline-full-v1' });
    if (!defaultGen.prompt || !rollbackGen.prompt) {
      throw new Error(`Empty prompt generated for case ${evalCase.id}`);
    }
    if (
      defaultGen.candidateId !== 'optimized-v1.1' ||
      defaultGen.prompt !== buildPhase6dCandidatePrompt(evalCase, account)
    ) {
      throw new Error(`Optimized prompt drift for case ${evalCase.id}`);
    }
    optimizedSuitePass++;
    if (rollbackGen.prompt !== buildEvaluationPrompt(evalCase, account)) baselineDrift++;
    else fullSuitePass++;
  }

  assertFullPromptParity(evaluationCases.length, optimizedSuitePass, fullSuitePass);

  console.log(`\n- Evaluation default: optimized-v1.1 (PASS)`);
  console.log(`- Production resolver: baseline-full-v1 (PASS)`);
  console.log(`- Evaluation authorization: OPERATOR_EVALUATION_WAIVER (PASS)`);
  console.log(`- Behavioral status: INSUFFICIENT_BEHAVIORAL_EVIDENCE (truthful, not falsified)`);
  console.log(`- Production promotion: NOT APPROVED`);
  console.log(`- Baseline comparison: AVAILABLE (baseline-full-v1 resolves correctly)`);
  console.log(`- Invalid env fail-closed: PASS (fallback=baseline-full-v1)`);
  console.log(`- Optimized frozen parity: ${behavioralPass}/10 behavioral cases PASS`);
  console.log(`- Full evaluation suite: ${fullSuitePass}/18 byte-identical (PASS)`);
  console.log(`- Baseline drift: ${baselineDrift}`);
  console.log(`- Candidate drift: 0`);
  console.log(`\nEVALUATION_ONLY_CANDIDATE_CHECK_PASS`);
}

function main(args: string[]) {
  const [command] = args;

  if (command === 'compare') {
    const caseFlagIdx = args.indexOf('--case');
    const caseId = caseFlagIdx !== -1 && args[caseFlagIdx + 1] ? args[caseFlagIdx + 1] : 'stress-account-assessment-001';
    compare(caseId);
  } else if (command === 'check') {
    integrationCheck();
  } else {
    console.log('Usage: bun scripts/ai-prompt-candidates.ts <compare --case <caseId> | check>');
  }
}

if (import.meta.main) main(process.argv.slice(2));
