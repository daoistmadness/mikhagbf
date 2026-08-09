import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import {
	buildElementCharactersExport,
	buildElementPackageExport,
	buildElementTeamExport,
	buildOwnedCharactersExport,
	buildRosterExport,
	normalizeRecurringTasksMode
} from '$lib/server/services/export-service';
import { checkShareRateLimit } from '$lib/server/rate-limiter';
import { resolvePublicExportUserId } from '$lib/server/services/public-export-service';

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
type Element = (typeof elements)[number];
const scopes = ['full', 'owned-characters', 'characters', 'team', 'element'] as const;
type Scope = (typeof scopes)[number];

function isScope(value: string | null): value is Scope {
	return !!value && scopes.includes(value as Scope);
}

function isElement(value: string | null): value is Element {
	return !!value && elements.includes(value as Element);
}

export const GET: RequestHandler = async ({ platform, params, url, getClientAddress }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
	}

	const ip = getClientAddress();
	const db = getDb(env);

	const { allowed } = await checkShareRateLimit(db, ip);
	if (!allowed) {
		return new Response('Rate limit exceeded', { status: 429 });
	}

	const slug = (params as Record<string, string>).slug;
	if (!slug) {
		return apiError(404, 'NOT_FOUND', 'Not found');
	}

	const userId = await resolvePublicExportUserId(db, slug);
	if (!userId) {
		return apiError(404, 'NOT_FOUND', 'Not found');
	}

	const scope = url.searchParams.get('scope') ?? 'full';
	const element = url.searchParams.get('element');
	if (!isScope(scope)) {
		return apiError(400, 'VALIDATION_ERROR', 'Invalid export scope.');
	}

	const elementRequired = ['characters', 'team', 'element'].includes(scope);
	if (elementRequired && !isElement(element)) {
		return apiError(400, 'VALIDATION_ERROR', 'Valid element is required for this export scope.');
	}

	const includeUnowned = url.searchParams.get('include_unowned') === 'true';
	const includeCharacterDetails = url.searchParams.get('include_character_details') === 'true';
	const promptOptimized = url.searchParams.get('prompt_optimized') === 'true';
	const includeUnownedCharactersParam = url.searchParams.get('include_unowned_characters');
	const includeUnownedCharacters = includeUnownedCharactersParam === null ? undefined : includeUnownedCharactersParam !== 'false';
	const characters = url.searchParams.get('characters');
	const charactersScope = characters === 'owned' || characters === 'all' ? characters : undefined;
	const recurringTasksMode = normalizeRecurringTasksMode(url.searchParams.get('recurring_tasks'));
	const include = url.searchParams.get('include');
	const includeKeys = include
		? include.split(',').map((value) => value.trim()).filter((value) => value.length > 0)
		: undefined;
	const format = url.searchParams.get('format') === 'compact' ? 'compact' : 'nested';

	if (scope === 'full') {
		return json(await buildRosterExport(db, userId, {
			includeUnowned,
			includeCharacterDetails,
			promptOptimized,
			includeUnownedCharacters,
			characters: charactersScope,
			recurringTasksMode,
			include: includeKeys,
			format
		}));
	}

	if (scope === 'owned-characters') {
		return json(await buildOwnedCharactersExport(db, userId, {
			includeCharacterDetails,
			promptOptimized,
			includeUnownedCharacters,
			characters: charactersScope,
			format
		}));
	}

	const el = element as Element;
	if (scope === 'characters') {
		return json(await buildElementCharactersExport(db, userId, el, {
			includeCharacterDetails,
			promptOptimized,
			includeUnownedCharacters,
			characters: charactersScope,
			format
		}));
	}
	if (scope === 'team') {
		return json(await buildElementTeamExport(db, userId, el, { format }));
	}

	return json(await buildElementPackageExport(db, userId, el, {
		includeUnowned,
		includeCharacterDetails,
		promptOptimized,
		includeUnownedCharacters,
		characters: charactersScope,
		format
	}));
};
