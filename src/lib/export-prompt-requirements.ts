import type { FaTeamCoverage, GbfElement, PromptDetail, PromptIntent } from '$lib/prompt-builder';

export type PromptExportRequirementOptions = {
	intent: PromptIntent;
	faTeamCoverage: FaTeamCoverage;
	promptDetail: PromptDetail;
};

export type PromptExportRequirements = {
	requiresReplacementFetch: boolean;
	reason: string | null;
	params: URLSearchParams;
};

const REQUIRED_ELEMENTS: GbfElement[] = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'];

export function getPromptExportRequirements(options: PromptExportRequirementOptions): PromptExportRequirements {
	if (options.intent !== 'build-fa-team' || options.faTeamCoverage !== 'all') {
		return {
			requiresReplacementFetch: false,
			reason: null,
			params: new URLSearchParams()
		};
	}

	const params = new URLSearchParams({
		scope: 'full',
		characters: 'owned',
		include_unowned_characters: 'false',
		include_character_details: 'true',
		prompt_optimized: 'true',
		format: 'compact',
		recurring_tasks: options.promptDetail === 'characters-only' ? 'none' : 'summary'
	});

	return {
		requiresReplacementFetch: true,
		reason: 'All-element Full Auto prompts require a full-account roster payload.',
		params
	};
}

export function isPayloadSufficientForPrompt(payload: Record<string, any> | null, requirements: PromptExportRequirements) {
	if (!requirements.requiresReplacementFetch) return true;
	if (!payload || typeof payload !== 'object') return false;
	if (payload.meta?.export_type !== 'full') return false;
	if (payload.summary?.payload_stats?.format !== 'compact') return false;
	if (payload.summary?.payload_stats?.unowned_characters_excluded !== true) return false;
	if (!Array.isArray(payload.characters)) return false;
	if (!Array.isArray(payload.weapons)) return false;
	if (!Array.isArray(payload.summons)) return false;
	if (!hasEveryElementBucket(payload.grids)) return false;
	if (!hasEveryElementBucket(payload.teams)) return false;
	if (!payload.readiness_summary || typeof payload.readiness_summary !== 'object') return false;
	if (!payload.profile || typeof payload.profile !== 'object') return false;
	return true;
}

export function shouldRefreshPromptPayload(payload: Record<string, any> | null, requirements: PromptExportRequirements) {
	return requirements.requiresReplacementFetch && !isPayloadSufficientForPrompt(payload, requirements);
}

function hasEveryElementBucket(value: unknown) {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	return REQUIRED_ELEMENTS.every((element) => Array.isArray((value as Record<string, unknown>)[element]));
}
