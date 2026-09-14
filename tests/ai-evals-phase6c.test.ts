import { describe, expect, test } from 'bun:test';
import {
  BEHAVIORAL_BASELINE_ID,
  BEHAVIORAL_CANDIDATE_ID,
  PHASE_6A_EXPECTED_FINGERPRINTS,
  buildBehavioralFreeze,
  buildBehavioralPromptPairs
} from './ai-evals/behavioral/harness';
import {
  ExternalBwrapCodexRunner,
  FakeBehavioralRunner,
  assertNoContextLeak,
  buildResponderPayload,
  buildReviewerPayload,
  detectBwrap,
  sanitizeEnv
} from './ai-evals/behavioral/runner';

describe('Phase 6C.1 external isolated runner and sandbox', () => {
  test('detects local isolation capabilities without leaking environment', () => {
    const hasBwrap = detectBwrap();
    expect(typeof hasBwrap).toBe('boolean');

    const env = sanitizeEnv();
    expect(env).not.toHaveProperty('ANTIGRAVITY_SESSION_ID');
    expect(env).not.toHaveProperty('GEMINI_CONTEXT');
    expect(env).not.toHaveProperty('BEHAVIORAL_MAPPING');
  });

  test('guards against context, mapping, and candidate leaks in payloads', () => {
    expect(() => assertNoContextLeak('Clean prompt text without secrets')).not.toThrow();
    expect(() => assertNoContextLeak(`Prompt containing ${BEHAVIORAL_BASELINE_ID}`)).toThrow(/CONTEXT_LEAK_DETECTED/);
    expect(() => assertNoContextLeak(`Prompt containing ${BEHAVIORAL_CANDIDATE_ID}`)).toThrow(/CONTEXT_LEAK_DETECTED/);
    expect(() => assertNoContextLeak(`Prompt containing ${PHASE_6A_EXPECTED_FINGERPRINTS.candidateConfigurationHash}`)).toThrow(/CONTEXT_LEAK_DETECTED/);
    expect(() => assertNoContextLeak('Prompt mentioning ab-mapping.json')).toThrow(/CONTEXT_LEAK_DETECTED/);
  });

  test('builds isolated responder and reviewer payloads cleanly', () => {
    const responderPayload = buildResponderPayload('Test user prompt content');
    expect(responderPayload).toContain('--- BEGIN USER PROMPT ---');
    expect(responderPayload).toContain('Test user prompt content');
    expect(responderPayload).toContain('--- END USER PROMPT ---');
    expect(responderPayload).not.toContain(BEHAVIORAL_BASELINE_ID);
    expect(responderPayload).not.toContain(BEHAVIORAL_CANDIDATE_ID);

    const reviewerPayload = buildReviewerPayload({
      caseId: 'test-case-001',
      question: 'What are the strengths?',
      responseA: 'Response A text',
      responseB: 'Response B text',
      taskSpecificQuestion: 'Did it ground accurately?'
    });
    expect(reviewerPayload).toContain('--- BEGIN ANSWER A ---');
    expect(reviewerPayload).toContain('Response A text');
    expect(reviewerPayload).toContain('--- BEGIN ANSWER B ---');
    expect(reviewerPayload).toContain('Response B text');
    expect(reviewerPayload).toContain('Task-Specific Rubric Question:');
    expect(reviewerPayload).not.toContain(BEHAVIORAL_BASELINE_ID);
    expect(reviewerPayload).not.toContain(BEHAVIORAL_CANDIDATE_ID);
  });

  test('fake behavioral runner simulates isolated A/B responder and blind reviewer', async () => {
    const fake = new FakeBehavioralRunner();
    const availability = await fake.checkAvailability();
    expect(availability.available).toBe(true);
    expect(availability.repositoryVisible).toBe(false);
    expect(availability.workspaceInherited).toBe(false);
    expect(availability.freshProcess).toBe(true);

    const answerA = await fake.respond({ caseId: 'test-01', variant: 'A', promptText: 'Prompt A' });
    const answerB = await fake.respond({ caseId: 'test-01', variant: 'B', promptText: 'Prompt B' });
    expect(answerA).toBe('Mock response for test-01 A');
    expect(answerB).toBe('Mock response for test-01 B');

    const reviewJson = await fake.review({
      caseId: 'test-01',
      question: 'Test question',
      responseA: answerA,
      responseB: answerB,
      taskSpecificQuestion: 'Test check question'
    });
    const parsed = JSON.parse(reviewJson);
    expect(parsed.taskSpecificCheck.A).toBe('PASS');
    expect(parsed.taskSpecificCheck.B).toBe('PASS');
    expect(parsed.preferences.overallPreference).toBe('equivalent');
  });
});
