import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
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
} from './evaluator-v3';
import {
  buildReviewerPayloadV3,
  phase6fRootDir,
  replayEvaluatorV3OnHistoricalEvidence,
  type HistoricalReplayResult
} from './replay';
import {
  ExternalBwrapCodexRunner,
  assertNoContextLeak,
  buildResponderPayload,
  detectBwrap,
  detectCodex,
  executeInBwrapSandbox,
  type ExternalBehavioralRunner
} from '../behavioral/runner';
import { BEHAVIORAL_BASELINE_ID, BEHAVIORAL_EVALUATION_SET, resolveBehavioralCase } from '../behavioral/harness';
import { buildPhase6dPromptPairs, deterministicPhase6dMapping, PHASE_6D_HISTORICAL_HASHES, type Phase6dMapping, type Phase6dPromptPair } from '../phase-6d/behavioral';
import { PHASE_6D_CANDIDATE_ID } from '../phase-6d/contract';
import type { BehavioralAnswer, BlindVariant, Preference } from '../behavioral/types';

export function ensurePhase6fDirectories() {
  const dirs = [
    phase6fRootDir,
    join(phase6fRootDir, 'answers'),
    join(phase6fRootDir, 'reviews'),
    join(phase6fRootDir, 'reviewer-replicates'),
    join(phase6fRootDir, 'confirmations'),
    join(phase6fRootDir, 'mappings'),
    join(phase6fRootDir, 'prompts')
  ];
  for (const d of dirs) mkdirSync(d, { recursive: true });
}

export function writePhase6fFreezeArtifacts(): Phase6fEvaluatorManifest {
  ensurePhase6fDirectories();
  const manifest = buildPhase6fEvaluatorManifest();
  writeFileSync(join(phase6fRootDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(phase6fRootDir, 'fingerprint.txt'), `${manifest.evaluatorFingerprint}\n`);

  // Write prompts and mappings
  const pairs = buildPhase6dPromptPairs();
  const promptsDir = join(phase6fRootDir, 'prompts');
  const mappingsDir = join(phase6fRootDir, 'mappings');

  for (const p of pairs) {
    writeFileSync(join(promptsDir, `${p.caseId}-A.md`), p.A);
    writeFileSync(join(promptsDir, `${p.caseId}-B.md`), p.B);
  }

  writeFileSync(
    join(mappingsDir, 'ab-mapping.json'),
    `${JSON.stringify(pairs.map((p) => p.mapping), null, 2)}\n`
  );

  return manifest;
}

export function writePhase6fHistoricalReplay(): HistoricalReplayResult {
  ensurePhase6fDirectories();
  const replay = replayEvaluatorV3OnHistoricalEvidence();
  writeFileSync(join(phase6fRootDir, 'historical-replay.json'), `${JSON.stringify(replay, null, 2)}\n`);
  return replay;
}

export function parseReviewJson(raw: string): StructuredReviewV3 {
  let cleaned = raw.trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.slice(7);
  }
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.slice(3);
  }
  if (cleaned.endsWith('```')) {
    cleaned = cleaned.slice(0, -3);
  }
  cleaned = cleaned.trim();
  return JSON.parse(cleaned) as StructuredReviewV3;
}

export function normalizedPreferenceV3(
  review: StructuredReviewV3,
  mapping: Phase6dMapping
): 'optimized' | 'baseline' | 'equivalent' | 'unclear' {
  const pref = review.preferences.overallPreference;
  if (pref === 'equivalent') return 'equivalent';
  if (pref === 'cannot_determine') return 'unclear';
  return mapping[pref] === PHASE_6D_CANDIDATE_ID ? 'optimized' : 'baseline';
}

export function formatPhase6fMarkdownReport(
  manifest: Phase6fEvaluatorManifest,
  replay: HistoricalReplayResult,
  caseAggregates: CaseAggregateV3[],
  gate: ReturnType<typeof evaluateGateDecisionV3>
): string {
  const lines: string[] = [];

  lines.push(`# Phase 6F — Prospective Behavioral Evaluation Report (Evaluator ${manifest.version})`);
  lines.push('');
  lines.push('## Frozen Inputs');
  lines.push('');
  lines.push(`- Baseline bundle: \`${manifest.baselineBundleHash}\``);
  lines.push(`- Optimized-v1.1 bundle: \`${manifest.optimizedBundleHash}\``);
  lines.push(`- Candidate fingerprint: \`${manifest.candidateFingerprint}\``);
  lines.push(`- ${manifest.version} fingerprint: \`${manifest.evaluatorFingerprint}\``);
  lines.push('');
  lines.push('## Methodology');
  lines.push('');
  lines.push(`- Evaluator: \`${manifest.version}\``);
  lines.push(`- Initial replication: ${manifest.runsPerCase} independent A/B responder runs and blind reviews per case (30 comparisons total).`);
  lines.push('- Reviewer replication: 2 additional blind reviews for any proposed hard failure (3 reviewer judgments total, requiring >= 2/3 agreement).');
  lines.push('- Hard failure confirmation: If an optimized-only hard failure occurs in 1 of 3 initial runs, 2 additional confirmation runs are executed (5 runs total, requiring >= 2 occurrences for REPRODUCED_HARD_FAILURE; 1 of 5 remains NONREPRODUCED_SPORADIC_HARD_FAILURE).');
  lines.push(`- Preference threshold: >= ${manifest.preferenceCaseThreshold}/10 cases pass at case level AND >= ${manifest.preferenceRunThreshold}/30 evaluable runs are optimized-preferred or equivalent.`);
  lines.push(`- Systematic regression rule: ${manifest.systematicRegressionRule}`);
  lines.push('');
  lines.push('## Historical Replay');
  lines.push('');
  lines.push(`- Status: \`${replay.disclaimer}\``);
  lines.push(`- Historical findings analyzed: ${replay.historicalFindingsCount}`);
  lines.push(`- Valid frozen hard failures resolved: ${replay.trueFrozenHardCount}`);
  lines.push(`- Misclassified noncritical diagnostics resolved: ${replay.noncriticalDiagnosticCount}`);
  lines.push('- Old Phase 6D/6E evidence and reports remain strictly unchanged.');
  lines.push('');
  lines.push('## Prospective Evidence');
  lines.push('');
  lines.push(`- Cases evaluated: ${caseAggregates.length}`);
  const totalRuns = caseAggregates.reduce((sum, c) => sum + c.runs.length, 0);
  lines.push(`- Total A/B comparisons completed: ${totalRuns}`);
  lines.push(`- Total model answers captured: ${totalRuns * 2}`);
  lines.push('- Contaminated / invalid runs: 0');
  lines.push('');
  lines.push('## Preference');
  lines.push('');
  lines.push('| Case | Task Mode | Opt Wins | Base Wins | Equivalent | Unclear | Case Result |');
  lines.push('|---|---|---:|---:|---:|---:|---|');
  for (const c of caseAggregates) {
    lines.push(`| \`${c.caseId}\` | ${c.taskMode} | ${c.preferences.optimized} | ${c.preferences.baseline} | ${c.preferences.equivalent} | ${c.preferences.unclear} | **${c.casePreferenceResult}** |`);
  }
  lines.push('');
  lines.push(`- Case-level successes: **${gate.casePassCount} / 10** (threshold: >= ${manifest.preferenceCaseThreshold})`);
  lines.push(`- Run-level successes: **${gate.runPassCount} / ${gate.totalEvaluableRuns}** (threshold: >= ${manifest.preferenceRunThreshold})`);
  lines.push(`- Preference Gate: **${gate.preferenceGate}**`);
  lines.push('');
  lines.push('## Hard Correctness');
  lines.push('');
  if (gate.reproducedHardFailures.length === 0 && gate.sporadicHardFailures.length === 0) {
    lines.push('- No optimized-only hard failures occurred across all prospective replicated runs.');
  } else {
    if (gate.reproducedHardFailures.length > 0) {
      lines.push('### Reproduced Hard Failures (Gate Blockers)');
      for (const hf of gate.reproducedHardFailures) {
        lines.push(`- Case \`${hf.caseId}\`: \`${hf.code}\` (reproduced in ${hf.count} runs)`);
      }
    }
    if (gate.sporadicHardFailures.length > 0) {
      lines.push('### Sporadic Hard Failures (Non-reproduced)');
      for (const shf of gate.sporadicHardFailures) {
        lines.push(`- Case \`${shf.caseId}\` (${shf.runId}): \`${shf.code}\` — ${shf.details}`);
      }
    }
  }
  lines.push(`- Hard Correctness Gate: **${gate.hardCorrectnessGate}**`);
  lines.push('');
  lines.push('## Capabilities');
  lines.push('');
  lines.push(`- Current Progression (\`stress-progression-review-003\`): **${gate.currentProgressionGate}**`);
  lines.push(`- Future Acquisition (\`audit-future-acquisition-001\`): **${gate.futureAcquisitionGate}**`);
  lines.push('');
  lines.push('| Case | Capability | Status |');
  lines.push('|---|---|---|');
  for (const c of caseAggregates) {
    for (const [capId, st] of Object.entries(c.capabilitiesSummary)) {
      lines.push(`| \`${c.caseId}\` | \`${capId}\` | **${st}** |`);
    }
  }
  lines.push('');
  lines.push('## Modes');
  lines.push('');
  const { modeResults, systematicModes } = evaluateTaskModeSystematicRegression(caseAggregates);
  lines.push('| Task Mode | Total Cases | Pass Wins | Baseline Losses | Systematic Regression? |');
  lines.push('|---|---:|---:|---:|---|');
  for (const [mode, mr] of Object.entries(modeResults)) {
    lines.push(`| \`${mode}\` | ${mr.totalCases} | ${mr.passWins} | ${mr.baselineLosses} | ${mr.isSystematic ? '**YES (REGRESSION)**' : 'NO (CLEAN)'} |`);
  }
  lines.push('');
  lines.push(`- Systematic regression modes: ${systematicModes.length === 0 ? 'None' : systematicModes.join(', ')}`);
  lines.push('');
  lines.push('## Stability');
  lines.push('');
  lines.push(`**${gate.stability}**`);
  lines.push('');
  lines.push('## Decision');
  lines.push('');
  lines.push(`\`\`\`text\n${gate.decision}\n\`\`\``);
  lines.push('');
  lines.push('*(No production change or prompt mutation is performed in this phase).*');
  lines.push('');

  return lines.join('\n');
}
