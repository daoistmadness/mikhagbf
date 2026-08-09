import { describe, expect, test } from 'bun:test';
import { buildFullPrompt, getQuestionPlaceholder, validatePromptBuildOptions } from '../app/lib/prompt-builder';

describe('prompt builder', () => {
  test('provides intent-specific questions and element guidance', () => {
    expect(getQuestionPlaceholder('analyze')).toContain('strengths and weaknesses');
    expect(getQuestionPlaceholder('build-fa-team', 'Fire')).toContain('Fire Full Auto team');
    expect(getQuestionPlaceholder('build-fa-team')).toContain('select an element above first');
  });

  test('requires an element for a single-element Full Auto prompt', () => {
    expect(() => validatePromptBuildOptions({ intent: 'build-fa-team', model: 'universal' })).toThrow(/valid element/i);
    expect(() => validatePromptBuildOptions({ intent: 'build-fa-team', model: 'universal', element: 'Fire' })).not.toThrow();
    expect(() => validatePromptBuildOptions({ intent: 'build-fa-team', model: 'universal', faTeamCoverage: 'all' })).not.toThrow();
  });

  test('keeps export version and omission warnings in generated prompts', () => {
    const prompt = buildFullPrompt({ intent: 'analyze', model: 'openai', promptDetail: 'fast-names-only' }, '{"characters":[]}');
    expect(prompt).toContain('[LIMITATION WARNING]');
    expect(prompt).toContain('ACCOUNT DATA (EXPORT V2.2.0)');

    const charactersOnly = buildFullPrompt({ intent: 'analyze', model: 'openai', promptDetail: 'characters-only' }, '{"characters":[]}');
    expect(charactersOnly).toContain('characters only');
    expect(charactersOnly).toContain('Weapons, summons, and grid setups are omitted');
  });
});
