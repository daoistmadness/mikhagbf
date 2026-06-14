import { describe, expect, test } from 'bun:test';
import { buildFullPrompt, buildSystemPrompt, type PromptIntent } from '../src/lib/prompt-builder';

const intents: PromptIntent[] = ['analyze', 'build-fa-team', 'review-grid', 'next-upgrades'];

describe('prompt builder', () => {
  for (const intent of intents) {
    test(`${intent} system prompt includes ownership authority`, () => {
      const prompt = buildSystemPrompt({ intent, model: 'openai' });

      expect(prompt).toContain('Only recommend characters, weapons, or summons marked `is_owned: true`.');
      expect(prompt).toContain('Never suggest an unowned item as an actionable recommendation.');
    });
  }

  test('all intents include all_characters_level_zero data-gap rule', () => {
    for (const intent of intents) {
      const prompt = buildSystemPrompt({ intent, model: 'openai' });

      expect(prompt).toContain('summary.payload_stats.all_characters_level_zero');
      expect(prompt).toContain('State this data gap explicitly');
    }
  });

  test('grid-relevant intents include null key skill priority rule', () => {
    for (const intent of ['build-fa-team', 'review-grid'] as PromptIntent[]) {
      const prompt = buildSystemPrompt({ intent, model: 'openai' });

      expect(prompt).toContain('key_skill_2');
      expect(prompt).toContain('key_skill_3');
      expect(prompt).toContain('priority fix');
    }
  });

	test('compact rule text is present only when includeUnownedCharacters is false', () => {
		for (const intent of intents) {
			const promptWithExclusion = buildSystemPrompt({ intent, model: 'openai', includeUnownedCharacters: false });
			expect(promptWithExclusion).toContain('This export excludes unowned character registry rows');
			expect(promptWithExclusion).toContain('Do not infer collection gaps');

      const promptWithoutExclusion = buildSystemPrompt({ intent, model: 'openai', includeUnownedCharacters: true });
      expect(promptWithoutExclusion).not.toContain('This export excludes unowned character registry rows');
			expect(promptWithoutExclusion).not.toContain('Do not infer collection gaps');
		}
	});

	test('compact export resolution rules appear only in compact format', () => {
		const compactPrompt = buildSystemPrompt({ intent: 'review-grid', model: 'openai', format: 'compact' });
		expect(compactPrompt).toContain('This export uses compact format');
		expect(compactPrompt).toContain('weapon_id');
		expect(compactPrompt).toContain('summon_id');

		const defaultPrompt = buildSystemPrompt({ intent: 'review-grid', model: 'openai', format: 'default' });
		expect(defaultPrompt).not.toContain('This export uses compact format');
		expect(defaultPrompt).not.toContain('weapon_id');
		expect(defaultPrompt).not.toContain('summon_id');
	});

	test('full auto reliability rules are included only for full auto prompts', () => {
		const fullAutoPrompt = buildFullPrompt('{"meta":{"schema_version":"2.2.0"}}', {
			intent: 'build-fa-team',
			model: 'openai',
			userQuestion: 'Build my best Fire Full Auto team'
		});
		expect(fullAutoPrompt).toContain('Full Auto reliability');
		expect(fullAutoPrompt).toContain('Prioritize consistency over burst.');

		const burstPrompt = buildFullPrompt('{"meta":{"schema_version":"2.2.0"}}', {
			intent: 'build-fa-team',
			model: 'openai',
			userQuestion: 'Help me with burst damage and manual raid review'
		});
		expect(burstPrompt).not.toContain('Full Auto reliability');
		expect(burstPrompt).not.toContain('Prioritize consistency over burst.');
	});
});
