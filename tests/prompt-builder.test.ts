import { describe, expect, test } from 'bun:test';
import {
  buildFullPrompt,
  getQuestionPlaceholder,
  validatePromptBuildOptions,
  TARGET_CONTENTS,
  TARGET_CONTENT_LABELS,
  CONTENT_PRESETS,
  CANONICAL_CONSTRAINTS,
  EVIDENCE_DISCIPLINE,
  EXISTING_BUILD_GUIDANCE,
  STRUCTURED_RESPONSE_CONTRACT,
  DATA_BOUNDARY_NOTE,
  type TargetContent
} from '../app/lib/prompt-builder';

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

  test('inserts canonical constraints and evidence discipline', () => {
    const prompt = buildFullPrompt({ intent: 'analyze', model: 'universal' }, '{"teams":[]}');

    // 11 Core Constraints
    expect(prompt).toContain('ACCOUNT CONSTRAINTS — TREAT EXPORTED ACCOUNT DATA AS AUTHORITATIVE');
    expect(prompt).toContain('1. Ownership');
    expect(prompt).toContain('2. Progression');
    expect(prompt).toContain('3. Character Identity');
    expect(prompt).toContain('4. Grid Slots');
    expect(prompt).toContain('5. Highlander');
    expect(prompt).toContain('duplicate checks apply to basic and extra weapon slots and exclude mainhand');
    expect(prompt).toContain('6. Element Alignment');
    expect(prompt).toContain('7. Summon / Grid Assumptions');
    expect(prompt).toContain('8. Missing Data');
    expect(prompt).toContain('Never convert missing data into zero');
    expect(prompt).toContain('9. Game Knowledge');
    expect(prompt).toContain('10. Feasibility');
    expect(prompt).toContain('11. Private Data Boundary');

    // Evidence discipline & Existing build guidance
    expect(prompt).toContain(EVIDENCE_DISCIPLINE);
    expect(prompt).toContain(EXISTING_BUILD_GUIDANCE);
    expect(prompt).toContain(DATA_BOUNDARY_NOTE);
  });

  test('inserts structured 8-section response contract', () => {
    const prompt = buildFullPrompt({ intent: 'analyze', model: 'universal' }, '{"characters":[]}');

    expect(prompt).toContain('## 1. Recommendation Summary');
    expect(prompt).toContain('## 2. MC / Mainhand Setup');
    expect(prompt).toContain('## 3. Team Composition');
    expect(prompt).toContain('## 4. Weapon Grid');
    expect(prompt).toContain('## 5. Summon Setup');
    expect(prompt).toContain('## 6. Tactical Execution & Failure Points');
    expect(prompt).toContain('## 7. Immediate Upgrade Priorities');
    expect(prompt).toContain('## 8. Uncertainties & Assumptions');
  });

  test('correctly embeds target content presets and custom context', () => {
    for (const tc of TARGET_CONTENTS) {
      const prompt = buildFullPrompt(
        {
          intent: 'analyze',
          model: 'universal',
          targetContent: tc,
          customTargetContext: 'NM200 Water FA solo run'
        },
        '{"characters":[]}'
      );

      expect(prompt).toContain(`Target Type: ${TARGET_CONTENT_LABELS[tc]}`);
      expect(prompt).toContain(`Planning Guidance: ${CONTENT_PRESETS[tc]}`);
      expect(prompt).toContain('Custom Context: NM200 Water FA solo run');
    }
  });

  test('no Chain-of-Thought or hidden reasoning requests in prompt', () => {
    const prompt = buildFullPrompt({ intent: 'analyze', model: 'universal' }, '{"characters":[]}');

    expect(prompt).not.toMatch(/\bChain-of-Thought\b/i);
    expect(prompt).not.toMatch(/\bCoT\b/);
    expect(prompt).not.toMatch(/think step by step/i);
    expect(prompt).not.toMatch(/show your reasoning/i);
    expect(prompt).not.toMatch(/reveal internal reasoning/i);
  });

  test('preserves raw JSON export payload without modification', () => {
    const rawPayload = JSON.stringify({
      meta: { schema_version: '2.2.0', export_type: 'full' },
      characters: [{ id: 1, name: 'Lancelot', level: 100, variant: 'Grand' }],
      grids: [{ id: 'grid-1', name: 'Water Magna', mainhand: { weaponId: 101, stars: 5 } }]
    });

    const prompt = buildFullPrompt({ intent: 'analyze', model: 'universal' }, rawPayload);
    expect(prompt).toContain(rawPayload);
  });
});
