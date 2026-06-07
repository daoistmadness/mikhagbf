import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { buildRosterExport } from '$lib/server/services/export-service';
import { checkShareRateLimit } from '$lib/server/rate-limiter';
import { resolvePublicExportUserId } from '$lib/server/services/public-export-service';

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

	const includeUnowned = url.searchParams.get('include_unowned') === 'true';
	const includeCharacterDetails = url.searchParams.get('include_character_details') === 'true';
	const exportPayload = await buildRosterExport(db, userId, { includeUnowned, includeCharacterDetails });

	return json(exportPayload);
};
