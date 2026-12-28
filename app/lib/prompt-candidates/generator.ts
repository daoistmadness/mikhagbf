// [app/lib/prompt-candidates/generator.ts]
// [Candidate-aware prompt generation pipeline — Phase 7B evaluation-only comparison]
// [Tech Stack: TanStack Start / Cloudflare Workers]

import { createHash } from 'node:crypto';
import { buildFullPrompt, type PromptBuildOptions } from '../prompt-builder';
import { buildPhase6dCandidatePrompt } from '../../../tests/ai-evals/phase-6d/contract';
import {
  resolveAiPromptCandidate,
  resolveRuntimeCandidate,
  AI_PROMPT_CANDIDATE_REGISTRY,
  type AiPromptCandidateId,
  type CandidateResolutionContext
} from './types';
import type { AccountExport, EvalCase } from '../../../tests/ai-evals/types';

/**
 * Privacy-safe observability metadata for a generated prompt.
 * Contains only structural metadata — no prompt content, no account data.
 */
export interface PromptGenerationMetadata {
  candidateId: AiPromptCandidateId;
  candidateVersion: string;
  taskMode: string;
  /** Evaluation authorization for the active candidate. */
  promotionAuthorization: string;
  /** Truthful behavioral gate status — may be INSUFFICIENT even if promoted. */
  behavioralGate: string;
  promptBytes: number;
  promptSha256: string;
  isDefault: boolean;
}

export interface GeneratePromptResult {
  candidateId: AiPromptCandidateId;
  prompt: string;
  promptSha256: string;
  byteLength: number;
  isDefault: boolean;
  meta: PromptGenerationMetadata;
}

/**
 * Logs privacy-safe prompt generation metadata.
 * Never logs prompt body, account JSON, or roster content.
 */
export function logPromptGenerationMetadata(meta: PromptGenerationMetadata): void {
  console.error(
    JSON.stringify({
      event: 'ai_prompt_generated',
      candidateId: meta.candidateId,
      candidateVersion: meta.candidateVersion,
      taskMode: meta.taskMode,
      promotionAuthorization: meta.promotionAuthorization,
      behavioralGate: meta.behavioralGate,
      promptBytes: meta.promptBytes,
      promptSha256: meta.promptSha256,
      isDefault: meta.isDefault
    })
  );
}

export function generatePromptForCase(
  evalCase: EvalCase,
  account: AccountExport,
  options?: {
    candidate?: string | null;
    context?: CandidateResolutionContext;
  }
): GeneratePromptResult {
  const candidateId = resolveAiPromptCandidate(options?.candidate, options?.context);
  const descriptor = AI_PROMPT_CANDIDATE_REGISTRY[candidateId];

  let prompt: string;
  if (candidateId === 'baseline-full-v1') {
    const promptOpts: PromptBuildOptions = {
      intent: evalCase.targetContext?.intent ?? 'analyze',
      model: 'universal',
      scope: 'full',
      element: evalCase.targetContext?.element,
      promptDetail: 'full',
      userQuestion: evalCase.userRequest,
      targetContent: evalCase.targetContext?.targetContent ?? 'general_farming',
      customTargetContext: evalCase.targetContext?.customTargetContext
    };
    prompt = buildFullPrompt(promptOpts, JSON.stringify(account));
  } else if (candidateId === 'optimized-v1.1') {
    prompt = buildPhase6dCandidatePrompt(evalCase, account);
  } else {
    throw new Error(`Unsupported candidate: ${String(candidateId)}`);
  }

  const promptSha256 = createHash('sha256').update(prompt).digest('hex');
  const byteLength = new TextEncoder().encode(prompt).length;
  const isDefaultCandidate = candidateId === descriptor.id && descriptor.default;

  const meta: PromptGenerationMetadata = {
    candidateId,
    candidateVersion: descriptor.version,
    taskMode: evalCase.taskMode,
    promotionAuthorization: descriptor.promotionAuthorization,
    behavioralGate: descriptor.behavioralGate,
    promptBytes: byteLength,
    promptSha256,
    isDefault: isDefaultCandidate
  };

  return {
    candidateId,
    prompt,
    promptSha256,
    byteLength,
    isDefault: isDefaultCandidate,
    meta
  };
}

export { resolveRuntimeCandidate };
