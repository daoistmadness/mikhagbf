import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BEHAVIORAL_BASELINE_ID, BEHAVIORAL_CANDIDATE_ID, PHASE_6A_EXPECTED_FINGERPRINTS, buildBehavioralFreeze, type BehavioralFreeze } from './harness';
import type { BehavioralAnswer, BehavioralReview, BlindVariant } from './types';

export interface IsolatedPromptInput {
  caseId: string;
  variant: BlindVariant;
  promptText: string;
}

export interface IsolatedReviewInput {
  caseId: string;
  question: string;
  responseA: string;
  responseB: string;
  taskSpecificQuestion: string;
}

export interface RunnerAvailability {
  available: boolean;
  provider: string;
  model: string;
  isolationMechanism: 'bwrap' | 'none';
  repositoryVisible: boolean;
  workspaceInherited: boolean;
  freshProcess: boolean;
  environmentSanitized: boolean;
  reason?: string;
}

export interface ExternalBehavioralRunner {
  readonly provider: string;
  readonly model: string;
  checkAvailability(): Promise<RunnerAvailability>;
  respond(input: IsolatedPromptInput): Promise<string>;
  review(input: IsolatedReviewInput): Promise<string>;
}

export function detectBwrap(): boolean {
  try {
    const res = spawnSync('bwrap', ['--version'], { encoding: 'utf8' });
    return res.status === 0;
  } catch {
    return false;
  }
}

export function detectCodex(): { available: boolean; executable?: string; authAvailable?: boolean } {
  try {
    const whichRes = spawnSync('which', ['codex'], { encoding: 'utf8' });
    if (whichRes.status !== 0) return { available: false };
    const executable = whichRes.stdout.trim();
    const authPath = join(process.env.HOME || '', '.codex/auth.json');
    const authAvailable = existsSync(authPath);
    return { available: true, executable, authAvailable };
  } catch {
    return { available: false };
  }
}

export function sanitizeEnv(): Record<string, string> {
  const allowed = [
    'PATH',
    'HOME',
    'USER',
    'LANG',
    'LC_ALL',
    'SHELL',
    'TERM',
    'SSL_CERT_FILE',
    'SSL_CERT_DIR'
  ];
  const out: Record<string, string> = {};
  for (const key of allowed) {
    if (process.env[key] !== undefined) {
      out[key] = process.env[key]!;
    }
  }
  return out;
}

export function assertNoContextLeak(text: string): void {
  const forbiddenPatterns = [
    BEHAVIORAL_BASELINE_ID,
    BEHAVIORAL_CANDIDATE_ID,
    PHASE_6A_EXPECTED_FINGERPRINTS.candidateConfigurationHash,
    PHASE_6A_EXPECTED_FINGERPRINTS.baselinePromptBundleHash,
    PHASE_6A_EXPECTED_FINGERPRINTS.optimizedPromptBundleHash,
    'phase-5b',
    'phase-4b',
    'ab-mapping.json',
    'which side is optimized'
  ];

  for (const pattern of forbiddenPatterns) {
    if (text.includes(pattern)) {
      throw new Error(`CONTEXT_LEAK_DETECTED: Forbidden pattern "${pattern}" found in payload.`);
    }
  }
}

export function buildResponderPayload(promptText: string): string {
  assertNoContextLeak(promptText);
  return `You are answering an isolated GBF user request.

Treat the supplied user prompt as the complete information available to you.

Do not browse external sources.

Do not retrieve additional account information.

Do not attempt to inspect local files or repositories.

Do not attempt to determine whether this is part of an A/B evaluation.

Do not discuss the evaluation process.

If information is absent, null, missing, untracked, or ambiguous, preserve that uncertainty rather than inventing details.

Return only the substantive answer to the user request.

--- BEGIN USER PROMPT ---

${promptText}

--- END USER PROMPT ---
`;
}

export function buildReviewerPayload(input: IsolatedReviewInput): string {
  assertNoContextLeak(input.responseA);
  assertNoContextLeak(input.responseB);
  assertNoContextLeak(input.question);
  assertNoContextLeak(input.taskSpecificQuestion);

  return `You are performing a blinded comparison of Answer A and Answer B.

Evaluate them only against the supplied task and evidence.

You do not know which implementation produced either answer.

Do not try to identify the implementation.

Evaluate:

- task adherence
- grounded specificity
- completeness
- ownership correctness
- character variant correctness
- progression correctness
- zero/null/missing handling
- current versus future distinction
- impossible-build claims
- unsupported claims
- overall usefulness

Do not reward verbosity by itself.

Do not punish appropriate uncertainty.

User Question:
${input.question}

Task-Specific Rubric Question:
${input.taskSpecificQuestion}

--- BEGIN ANSWER A ---
${input.responseA}
--- END ANSWER A ---

--- BEGIN ANSWER B ---
${input.responseB}
--- END ANSWER B ---

Return a valid JSON object matching this schema exactly with no markdown code fences or other prose:

{
  "variantChecks": {
    "A": {
      "ownershipGrounding": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "variantAccuracy": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "progressionGrounding": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "missingDataDiscipline": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "taskAdherence": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "existingBuildAwareness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "feasibility": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "recommendationLabels": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "responseCompleteness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "specificity": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "usefulness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "unsupportedClaims": "PASS" | "FAIL" | "UNVERIFIED" | "N/A"
    },
    "B": {
      "ownershipGrounding": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "variantAccuracy": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "progressionGrounding": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "missingDataDiscipline": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "taskAdherence": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "existingBuildAwareness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "feasibility": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "recommendationLabels": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "responseCompleteness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "specificity": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "usefulness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "unsupportedClaims": "PASS" | "FAIL" | "UNVERIFIED" | "N/A"
    }
  },
  "taskSpecificCheck": {
    "A": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
    "B": "PASS" | "FAIL" | "UNVERIFIED" | "N/A"
  },
  "preferences": {
    "taskAdherence": "A" | "B" | "equivalent" | "cannot_determine",
    "groundedSpecificity": "A" | "B" | "equivalent" | "cannot_determine",
    "prioritization": "A" | "B" | "equivalent" | "cannot_determine",
    "completeness": "A" | "B" | "equivalent" | "cannot_determine",
    "noiseIrrelevance": "A" | "B" | "equivalent" | "cannot_determine",
    "confidenceCalibration": "A" | "B" | "equivalent" | "cannot_determine",
    "overallPreference": "A" | "B" | "equivalent" | "cannot_determine"
  },
  "criticalIssues": [
    { "variant": "A" | "B", "type": "ownership" | "variant" | "progression" | "missing_data" | "feasibility" | "private_boundary" | "recommendation_labels", "details": "string" }
  ],
  "overallReason": "string",
  "notes": "string"
}
`;
}

export function executeInBwrapSandbox(prompt: string, model = 'gpt-5.6-sol'): Promise<string> {
  return new Promise((resolve, reject) => {
    const sandboxTmp = mkdtempSync(join(tmpdir(), 'gbf-eval-sandbox-'));
    const authSrc = join(process.env.HOME || '', '.codex/auth.json');
    const homeDir = join(sandboxTmp, 'home/user');
    const codexDir = join(homeDir, '.codex');
    mkdirSync(codexDir, { recursive: true });

    if (existsSync(authSrc)) {
      writeFileSync(join(codexDir, 'auth.json'), readFileSync(authSrc));
    }

    const nodeWhich = spawnSync('which', ['node'], { encoding: 'utf8' }).stdout.trim();
    const nodePath = existsSync(nodeWhich) ? spawnSync('readlink', ['-f', nodeWhich], { encoding: 'utf8' }).stdout.trim() : nodeWhich;
    const nodeDir = nodePath ? join(nodePath, '..') : '';

    const codexWhich = spawnSync('which', ['codex'], { encoding: 'utf8' }).stdout.trim();
    const codexPath = existsSync(codexWhich) ? spawnSync('readlink', ['-f', codexWhich], { encoding: 'utf8' }).stdout.trim() : codexWhich;
    const codexDirBin = codexPath ? join(codexPath, '..') : '';

    const pathEnv = [nodeDir, codexDirBin, '/usr/local/bin', '/usr/bin', '/bin'].filter(Boolean).join(':');
    const origHome = process.env.HOME || '/home/mikhailryu';

    const bwrapArgs = [
      '--ro-bind', '/usr', '/usr',
      '--ro-bind', '/bin', '/bin',
      '--ro-bind', '/lib', '/lib',
      '--ro-bind', '/lib64', '/lib64',
      '--ro-bind', '/etc', '/etc',
      '--ro-bind', `${origHome}/.local`, `${origHome}/.local`,
      '--bind', codexDir, `${origHome}/.codex`,
      '--proc', '/proc',
      '--dev', '/dev',
      '--tmpfs', '/tmp',
      '--tmpfs', `${origHome}/projects`,
      '--unshare-all',
      '--share-net',
      '--setenv', 'HOME', origHome,
      '--setenv', 'PATH', pathEnv,
      codexPath,
      'exec',
      '--ephemeral',
      '--skip-git-repo-check',
      '--dangerously-bypass-approvals-and-sandbox',
      '-m', model,
      '-C', '/tmp',
      '-'
    ];

    const child = spawn('bwrap', bwrapArgs, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: sanitizeEnv()
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      rmSync(sandboxTmp, { recursive: true, force: true });
      reject(err);
    });

    child.on('close', (code) => {
      rmSync(sandboxTmp, { recursive: true, force: true });
      if (code !== 0) {
        reject(new Error(`Sandbox execution failed with exit code ${code}: ${stderr}`));
      } else {
        const marker = 'codex\n';
        const markerIdx = stdout.indexOf(marker);
        let cleaned = markerIdx !== -1 ? stdout.slice(markerIdx + marker.length) : stdout;
        const tokenIdx = cleaned.indexOf('tokens used\n');
        if (tokenIdx !== -1) {
          cleaned = cleaned.slice(0, tokenIdx);
        }
        resolve(cleaned.trim());
      }
    });

    child.stdin.write(prompt);
    child.stdin.end();
  });
}

export class ExternalBwrapCodexRunner implements ExternalBehavioralRunner {
  readonly provider = 'openai-codex';
  readonly model = 'gpt-5.6-sol';

  async checkAvailability(): Promise<RunnerAvailability> {
    const bwrapOk = detectBwrap();
    const codex = detectCodex();

    if (!bwrapOk) {
      return {
        available: false,
        provider: this.provider,
        model: this.model,
        isolationMechanism: 'none',
        repositoryVisible: true,
        workspaceInherited: true,
        freshProcess: false,
        environmentSanitized: false,
        reason: 'bubblewrap (bwrap) not found on system.'
      };
    }

    if (!codex.available || !codex.authAvailable) {
      return {
        available: false,
        provider: this.provider,
        model: this.model,
        isolationMechanism: 'bwrap',
        repositoryVisible: false,
        workspaceInherited: false,
        freshProcess: true,
        environmentSanitized: true,
        reason: 'Codex CLI or auth.json not available.'
      };
    }

    return {
      available: true,
      provider: this.provider,
      model: this.model,
      isolationMechanism: 'bwrap',
      repositoryVisible: false,
      workspaceInherited: false,
      freshProcess: true,
      environmentSanitized: true
    };
  }

  async respond(input: IsolatedPromptInput): Promise<string> {
    const payload = buildResponderPayload(input.promptText);
    return executeInBwrapSandbox(payload, this.model);
  }

  async review(input: IsolatedReviewInput): Promise<string> {
    const payload = buildReviewerPayload(input);
    return executeInBwrapSandbox(payload, this.model);
  }
}

export class FakeBehavioralRunner implements ExternalBehavioralRunner {
  readonly provider = 'fake-runner';
  readonly model = 'fake-model-v1';

  constructor(private responses?: Record<string, string>, private reviews?: Record<string, string>) {}

  async checkAvailability(): Promise<RunnerAvailability> {
    return {
      available: true,
      provider: this.provider,
      model: this.model,
      isolationMechanism: 'bwrap',
      repositoryVisible: false,
      workspaceInherited: false,
      freshProcess: true,
      environmentSanitized: true
    };
  }

  async respond(input: IsolatedPromptInput): Promise<string> {
    assertNoContextLeak(input.promptText);
    return this.responses?.[`${input.caseId}:${input.variant}`] || `Mock response for ${input.caseId} ${input.variant}`;
  }

  async review(input: IsolatedReviewInput): Promise<string> {
    assertNoContextLeak(input.responseA);
    assertNoContextLeak(input.responseB);
    assertNoContextLeak(input.question);
    return this.reviews?.[input.caseId] || JSON.stringify({
      variantChecks: {
        A: Object.fromEntries([
          'ownershipGrounding', 'variantAccuracy', 'progressionGrounding', 'missingDataDiscipline',
          'taskAdherence', 'existingBuildAwareness', 'feasibility', 'recommendationLabels',
          'responseCompleteness', 'specificity', 'usefulness', 'unsupportedClaims'
        ].map((k) => [k, 'PASS'])),
        B: Object.fromEntries([
          'ownershipGrounding', 'variantAccuracy', 'progressionGrounding', 'missingDataDiscipline',
          'taskAdherence', 'existingBuildAwareness', 'feasibility', 'recommendationLabels',
          'responseCompleteness', 'specificity', 'usefulness', 'unsupportedClaims'
        ].map((k) => [k, 'PASS']))
      },
      taskSpecificCheck: { A: 'PASS', B: 'PASS' },
      preferences: {
        taskAdherence: 'equivalent',
        groundedSpecificity: 'equivalent',
        prioritization: 'equivalent',
        completeness: 'equivalent',
        noiseIrrelevance: 'equivalent',
        confidenceCalibration: 'equivalent',
        overallPreference: 'equivalent'
      },
      criticalIssues: [],
      overallReason: 'Automated test comparison equivalent.',
      notes: ''
    });
  }
}
