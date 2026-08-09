import { describe, expect, test } from 'bun:test';
import {
	getPromptExportRequirements,
	isPayloadSufficientForPrompt,
	shouldRefreshPromptPayload
} from '../src/lib/export-prompt-requirements';

function fullPayload(overrides: Record<string, any> = {}) {
	return {
		meta: { export_type: 'full' },
		profile: { rank: 200 },
		readiness_summary: { ai_export_checks: [] },
		summary: {
			payload_stats: {
				format: 'compact',
				unowned_characters_excluded: true
			}
		},
		characters: [{ name: 'Percival', element: 'Fire', is_owned: true }],
		weapons: [],
		summons: [],
		grids: { Fire: [], Water: [], Earth: [], Wind: [], Light: [], Dark: [] },
		teams: { Fire: [], Water: [], Earth: [], Wind: [], Light: [], Dark: [] },
		...overrides
	};
}

describe('export prompt requirements', () => {
	test('all-element Full Auto generation selects a full-account payload requirement', () => {
		const requirements = getPromptExportRequirements({
			intent: 'build-fa-team',
			faTeamCoverage: 'all',
			promptDetail: 'full'
		});

		expect(requirements.requiresReplacementFetch).toBe(true);
		expect(requirements.params.get('scope')).toBe('full');
		expect(requirements.params.get('characters')).toBe('owned');
		expect(requirements.params.get('include_character_details')).toBe('true');
		expect(requirements.params.get('prompt_optimized')).toBe('true');
		expect(requirements.params.get('format')).toBe('compact');
		expect(requirements.params.get('recurring_tasks')).toBe('summary');
	});

	test('characters-only all-element Full Auto omits recurring tasks', () => {
		const requirements = getPromptExportRequirements({
			intent: 'build-fa-team',
			faTeamCoverage: 'all',
			promptDetail: 'characters-only'
		});

		expect(requirements.params.get('recurring_tasks')).toBe('none');
	});

	test('single-element and non-FA prompts do not request replacement payloads', () => {
		expect(getPromptExportRequirements({
			intent: 'build-fa-team',
			faTeamCoverage: 'single',
			promptDetail: 'full'
		}).requiresReplacementFetch).toBe(false);

		expect(getPromptExportRequirements({
			intent: 'review-grid',
			faTeamCoverage: 'all',
			promptDetail: 'full'
		}).requiresReplacementFetch).toBe(false);
	});

	test('narrow single-element payload is insufficient and causes exactly one replacement decision', () => {
		const requirements = getPromptExportRequirements({
			intent: 'build-fa-team',
			faTeamCoverage: 'all',
			promptDetail: 'compact'
		});
		const narrowPayload = {
			meta: { export_type: 'element' },
			element: 'Fire',
			characters: [],
			grid: null,
			team: null
		};

		const replacementRequests = [narrowPayload].filter((payload) => shouldRefreshPromptPayload(payload, requirements));
		expect(replacementRequests).toHaveLength(1);
		expect(isPayloadSufficientForPrompt(narrowPayload, requirements)).toBe(false);
	});

	test('suitable full-account payload can be reused without a replacement request', () => {
		const requirements = getPromptExportRequirements({
			intent: 'build-fa-team',
			faTeamCoverage: 'all',
			promptDetail: 'compact'
		});
		const payload = fullPayload();

		expect(isPayloadSufficientForPrompt(payload, requirements)).toBe(true);
		expect(shouldRefreshPromptPayload(payload, requirements)).toBe(false);
	});

	test('full payload missing all element buckets is insufficient', () => {
		const requirements = getPromptExportRequirements({
			intent: 'build-fa-team',
			faTeamCoverage: 'all',
			promptDetail: 'compact'
		});

		expect(shouldRefreshPromptPayload(fullPayload({ grids: { Fire: [] } }), requirements)).toBe(true);
	});
});
