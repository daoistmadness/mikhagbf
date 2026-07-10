import { describe, expect, test } from 'bun:test';
import {
	GBF_ELEMENTS,
	buildFullPrompt,
	buildPromptPayloadJson,
	buildSystemPrompt,
	type PromptIntent,
	type PromptModel
} from '../src/lib/prompt-builder';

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
			element: 'Fire',
			userQuestion: 'Build my best Fire Full Auto team'
		});
		expect(fullAutoPrompt).toContain('Full Auto reliability');
		expect(fullAutoPrompt).toContain('Prioritize consistency over burst.');

		const burstPrompt = buildFullPrompt('{"meta":{"schema_version":"2.2.0"}}', {
			intent: 'build-fa-team',
			model: 'openai',
			element: 'Fire',
			userQuestion: 'Help me with burst damage and manual raid review'
		});
		expect(burstPrompt).not.toContain('Full Auto reliability');
		expect(burstPrompt).not.toContain('Prioritize consistency over burst.');
	});

	test('single-element Full Auto mode requires an element', () => {
		expect(() => buildFullPrompt('{}', {
			intent: 'build-fa-team',
			model: 'openai',
			faTeamCoverage: 'single'
		})).toThrow('A valid element is required');
	});

	test('existing single-element Full Auto behavior remains compatible when an element is provided', () => {
		const prompt = buildFullPrompt('{"characters":[]}', {
			intent: 'build-fa-team',
			model: 'openai',
			element: 'Fire',
			faTeamCoverage: 'single',
			userQuestion: 'Build a Fire Full Auto team'
		});

		expect(prompt).toContain('Element filter: Fire');
		expect(prompt).toContain('Use this Full Auto team-building output structure');
		expect(prompt).toContain('Build a Fire Full Auto team');
	});

	test('all-element Full Auto mode does not require an element and requests one combined response', () => {
		const prompt = buildFullPrompt('{"characters":[],"grids":{},"teams":{}}', {
			intent: 'build-fa-team',
			model: 'openai',
			faTeamCoverage: 'all'
		});

		expect(prompt).toContain('Full Auto coverage: all six elements');
		expect(prompt).toContain('Produce one combined Full Auto recommendation response');
		expect(prompt).toContain('Do not ask for six exports');
		expect(prompt).toContain('do not create six files');
	});

	test('all-element Full Auto prompt contains exactly the six canonical element sections', () => {
		const prompt = buildFullPrompt('{"characters":[]}', {
			intent: 'build-fa-team',
			model: 'openai',
			faTeamCoverage: 'all'
		});

		for (const element of GBF_ELEMENTS) {
			expect(prompt).toContain(`### ${element} Full Auto Team`);
		}
		expect((prompt.match(/### .* Full Auto Team/g) ?? [])).toHaveLength(6);
	});

	test('all-element Full Auto prompt includes ownership, no-invention, readiness, account, and priority rules', () => {
		const prompt = buildFullPrompt('{"characters":[]}', {
			intent: 'build-fa-team',
			model: 'openai',
			faTeamCoverage: 'all'
		});

		expect(prompt).toContain('Do not treat unowned characters as selectable team members.');
		expect(prompt).toContain('Do not treat registry-only weapons or summons as owned.');
		expect(prompt).toContain('Do not invent weapon coefficients');
		expect(prompt).toContain('Readiness status: choose exactly one of');
		expect(prompt).toContain('Ready now');
		expect(prompt).toContain('Insufficient exported data');
		expect(prompt).toContain('## Account-Level Findings');
		expect(prompt).toContain('## Cross-Element Priority List');
	});

	test('all model wrappers retain all-element Full Auto instructions and custom questions', () => {
		const models: PromptModel[] = ['openai', 'gemini', 'claude', 'grok', 'universal'];

		for (const model of models) {
			const prompt = buildFullPrompt('{"characters":[]}', {
				intent: 'build-fa-team',
				model,
				faTeamCoverage: 'all',
				userQuestion: 'Prioritize FA teams for hard solo content.'
			});

			expect(prompt).toContain('Prioritize FA teams for hard solo content.');
			expect(prompt).toContain('### Fire Full Auto Team');
			expect(prompt).toContain('### Dark Full Auto Team');
		}
	});

	test('all-element compact payload keeps full account buckets instead of one selected element', () => {
		const payload = JSON.parse(buildPromptPayloadJson(
			JSON.stringify({
				meta: { schema_version: '2.2.0', export_type: 'full' },
				profile: { rank: 200 },
				readiness_summary: { overall_status: 'warning' },
				summary: { payload_stats: { format: 'compact' } },
				characters: [
					{ id: 1, name: 'Percival', element: 'Fire', is_owned: true },
					{ id: 2, name: 'Europa', element: 'Water', is_owned: true },
					{ id: 3, name: 'Anila', element: 'Fire', is_owned: false }
				],
				weapons: [{ id: 10, name: 'Colossus Cane Omega' }],
				summons: [{ id: 20, name: 'Colossus Omega' }],
				grids: { Fire: [], Water: [], Earth: [], Wind: [], Light: [], Dark: [] },
				teams: { Fire: [], Water: [], Earth: [], Wind: [], Light: [], Dark: [] }
			}),
			{
				intent: 'build-fa-team',
				model: 'openai',
				faTeamCoverage: 'all',
				promptDetail: 'compact'
			}
		));

		expect(payload.characters.map((character: any) => character.name)).toEqual(['Percival', 'Europa']);
		expect(Object.keys(payload.grids)).toEqual(['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark']);
		expect(Object.keys(payload.teams)).toEqual(['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark']);
		expect(payload.weapons[0].name).toBe('Colossus Cane Omega');
	});

	test('all-element reduced detail warnings explain omitted validation data', () => {
		const fastPrompt = buildFullPrompt('{"characters":[]}', {
			intent: 'build-fa-team',
			model: 'openai',
			faTeamCoverage: 'all',
			promptDetail: 'fast-names-only'
		});
		const charactersOnlyPrompt = buildFullPrompt('{"characters":[]}', {
			intent: 'build-fa-team',
			model: 'openai',
			faTeamCoverage: 'all',
			promptDetail: 'characters-only'
		});

		expect(fastPrompt).toContain('Grid readiness cannot be reliably verified');
		expect(fastPrompt).toContain('roster-level suggestions');
		expect(charactersOnlyPrompt).toContain('Only character lineups can be suggested');
		expect(charactersOnlyPrompt).toContain('Full Auto readiness cannot be established from character names alone');
	});

	test('compact prompt payload keeps focused roster and readiness data only', () => {
		const payload = JSON.parse(
			buildPromptPayloadJson(
				JSON.stringify({
					meta: { schema_version: '2.2.0', export_type: 'full', generated_at: 1 },
					profile: { rank: 200 },
					readiness_summary: { overall_status: 'warning' },
					summary: {
						payload_stats: {
							characters: 3,
							owned_characters: 2,
							weapons_exported: 1,
							summons_exported: 1
						}
					},
					characters: [
						{ id: 1, name: 'Percival', element: 'Fire', version: 'SSR', is_owned: true, level: 100 },
						{ id: 2, name: 'Anila', element: 'Fire', version: 'SSR', is_owned: true, level: 80 },
						{ id: 3, name: 'Europa', element: 'Water', version: 'SSR', is_owned: true, level: 90 }
					],
					weapons: [{ id: 10, name: 'Colossus Cane Omega', element: 'Fire', type: 'Axe', series: 'Omega' }],
					summons: [{ id: 20, name: 'Colossus Omega', element: 'Fire', series: 'Omega' }],
					grids: {
						Fire: [
							{
								id: 7,
								name: 'Fire QA Grid',
								element: 'Fire',
								category: 'QA',
								weapons: {
									mainhand: [{ slot_index: 0, slot_type: 'mainhand', weapon: { id: 10 } }],
									basic: [],
									extra: []
								},
								summons: {
									main: [{ slot_index: 0, slot_type: 'main', summon: { id: 20 } }],
									friend: [],
									sub: [],
									sub_aura: []
								}
							}
						]
					},
					teams: {
						Fire: [
							{
								id: 12,
								name: 'Fire QA Team',
								element: 'Fire',
								linked_grid_id: 7,
								mc: { class: 'Relic Buster', skills: ['A'], notes: '', mainhand_note: '' },
								characters: [
									{ slot_index: 0, character_id: 1, character_name: 'Percival', element: 'Fire' },
									{ slot_index: 3, character_id: 3, character_name: 'Europa', element: 'Water' }
								]
							}
						]
					},
					recurring_tasks: {
						daily: [{ id: 1, status: { is_completed: false, skipped: false } }],
						weekly: [{ id: 2, status: { is_completed: true, skipped: false } }],
						monthly: [],
						summary: { daily_completed: 0, daily_total: 1, weekly_completed: 1, weekly_total: 1, monthly_completed: 0, monthly_total: 0 }
					}
				}),
				{
					intent: 'review-grid',
					model: 'openai',
					element: 'Fire',
					userQuestion: 'Need an upgrade checklist',
					promptDetail: 'compact'
				}
			)
		);

		expect(payload.meta).toBeTruthy();
		expect(payload.profile).toBeTruthy();
		expect(payload.readiness_summary).toBeTruthy();
		expect(payload.element).toBe('Fire');
		expect(payload.grid?.name).toBe('Fire QA Grid');
		expect(payload.team?.name).toBe('Fire QA Team');
		expect(payload.characters.map((character: any) => character.name)).toEqual(expect.arrayContaining(['Percival', 'Anila', 'Europa']));
		expect(payload.characters.every((character: any) => 'level' in character)).toBe(true);
		expect(payload.weapons[0].name).toBe('Colossus Cane Omega');
		expect(payload.summons[0].name).toBe('Colossus Omega');
		expect(payload.recurring_tasks.daily).toHaveLength(1);
		expect(payload.recurring_tasks.weekly).toHaveLength(0);
		expect(payload.summary.payload_stats.characters).toBe(3);
	});

	test('fast names only payload strips progression details and keeps warning text', () => {
		const payload = JSON.parse(
			buildPromptPayloadJson(
				JSON.stringify({
					meta: { schema_version: '2.2.0', export_type: 'full', generated_at: 1 },
					characters: [
						{ id: 1, name: 'Percival', element: 'Fire', version: 'SSR', is_owned: true, level: 100, notes: 'x' }
					],
					weapons: [{ id: 10, name: 'Colossus Cane Omega', element: 'Fire', type: 'Axe', series: 'Omega' }],
					summons: [{ id: 20, name: 'Colossus Omega', element: 'Fire', series: 'Omega' }],
					grids: {
						Fire: [
							{
								id: 7,
								name: 'Fire QA Grid',
								element: 'Fire',
								category: 'QA',
								weapons: {
									mainhand: [{ slot_index: 0, slot_type: 'mainhand', weapon: { id: 10 } }],
									basic: [],
									extra: []
								},
								summons: {
									main: [{ slot_index: 0, slot_type: 'main', summon: { id: 20 } }],
									friend: [],
									sub: [],
									sub_aura: []
								}
							}
						]
					},
					teams: {
						Fire: [
							{
								name: 'Fire QA Team',
								element: 'Fire',
								linked_grid_id: 7,
								characters: [{ character_name: 'Percival', element: 'Fire', slot_index: 0 }]
							}
						]
					}
				}),
				{
					intent: 'review-grid',
					model: 'openai',
					element: 'Fire',
					userQuestion: 'Quick names-only review',
					promptDetail: 'fast-names-only'
				}
			)
		);

		const prompt = buildFullPrompt(
			JSON.stringify({
				meta: { schema_version: '2.2.0', export_type: 'full', generated_at: 1 },
				characters: [
					{ id: 1, name: 'Percival', element: 'Fire', version: 'SSR', is_owned: true, level: 100, notes: 'x' }
				],
				weapons: [{ id: 10, name: 'Colossus Cane Omega', element: 'Fire', type: 'Axe', series: 'Omega' }],
				summons: [{ id: 20, name: 'Colossus Omega', element: 'Fire', series: 'Omega' }],
				grids: {
					Fire: [
						{
							id: 7,
							name: 'Fire QA Grid',
							element: 'Fire',
							category: 'QA',
							weapons: {
								mainhand: [{ slot_index: 0, slot_type: 'mainhand', weapon: { id: 10 } }],
								basic: [],
								extra: []
							},
							summons: {
								main: [{ slot_index: 0, slot_type: 'main', summon: { id: 20 } }],
								friend: [],
								sub: [],
								sub_aura: []
							}
						}
					]
				},
				teams: {
					Fire: [
						{
							name: 'Fire QA Team',
							element: 'Fire',
							linked_grid_id: 7,
							characters: [{ character_name: 'Percival', element: 'Fire', slot_index: 0 }]
						}
					]
				}
			}),
			{
				intent: 'review-grid',
				model: 'openai',
				element: 'Fire',
				userQuestion: 'Quick names-only review',
				promptDetail: 'fast-names-only'
			}
		);

		expect(payload.characters[0]).toEqual({
			name: 'Percival',
			element: 'Fire',
			version: 'SSR',
			is_owned: true
		});
		expect(payload.weapons[0]).toEqual({
			name: 'Colossus Cane Omega',
			element: 'Fire',
			type: 'Axe',
			series: 'Omega'
		});
		expect(payload.summons[0]).toEqual({
			name: 'Colossus Omega',
			element: 'Fire',
			series: 'Omega'
		});
		expect(prompt).toContain('Grid readiness cannot be reliably verified');
		expect(prompt).toContain('roster-level suggestion');
		expect(prompt).toContain('Fast names only');
		expect(prompt).toContain('Percival');
		expect(prompt).toContain('Colossus Cane Omega');
	});

	test('characters only payload keeps roster brainstorming narrow and warns clearly', () => {
		const payload = JSON.parse(
			buildPromptPayloadJson(
				JSON.stringify({
					meta: { schema_version: '2.2.0', export_type: 'full', generated_at: 1 },
					characters: [
						{ id: 1, name: 'Percival', element: 'Fire', version: 'SSR', is_owned: true },
						{ id: 2, name: 'Europa', element: 'Water', version: 'SSR', is_owned: true }
					],
					teams: {
						Fire: [
							{
								name: 'Fire QA Team',
								element: 'Fire',
								characters: [{ character_name: 'Percival', element: 'Fire', slot_index: 0 }]
							}
						]
					}
				}),
				{
					intent: 'analyze',
					model: 'openai',
					element: 'Fire',
					userQuestion: 'Roster brainstorming only',
					promptDetail: 'characters-only'
				}
			)
		);

		const prompt = buildFullPrompt(
			JSON.stringify({
				meta: { schema_version: '2.2.0', export_type: 'full', generated_at: 1 },
				characters: [
					{ name: 'Percival', element: 'Fire', version: 'SSR', is_owned: true },
					{ name: 'Europa', element: 'Water', version: 'SSR', is_owned: true }
				],
				teams: {
					Fire: [
						{
							name: 'Fire QA Team',
							element: 'Fire',
							characters: [{ character_name: 'Percival', element: 'Fire', slot_index: 0 }]
						}
					]
				}
			}),
			{
				intent: 'analyze',
				model: 'openai',
				element: 'Fire',
				userQuestion: 'Roster brainstorming only',
				promptDetail: 'characters-only'
			}
		);

		expect(payload).toEqual({
			meta: { schema_version: '2.2.0', export_type: 'full', generated_at: 1 },
			element: 'Fire',
			team: {
				name: 'Fire QA Team',
				element: 'Fire',
				characters: [{ character_name: 'Percival', element: 'Fire', slot_index: 0 }]
			},
			characters: [
				{ name: 'Percival', element: 'Fire', version: 'SSR', is_owned: true }
			]
		});
		expect(prompt).toContain('Only character lineups can be suggested');
		expect(prompt).toContain('Full Auto readiness cannot be established from character names alone');
		expect(prompt).toContain('Characters only');
		expect(prompt).toContain('Percival');
	});
});
