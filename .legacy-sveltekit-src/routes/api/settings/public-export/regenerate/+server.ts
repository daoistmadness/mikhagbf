import type { RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { regeneratePublicExportLink } from '$lib/server/services/public-export-service';

export const POST: RequestHandler = async ({ platform, locals, url }) => {
	const env = platform?.env;
	if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

	const db = getDb(env);
	const userId = locals.user!.id;
	
	try {
		const status = await regeneratePublicExportLink(db, userId, url.origin);
		return apiOk(status);
	} catch (error) {
		console.error('Failed to regenerate public export', error);
		return apiError(500, 'INTERNAL_ERROR', 'Failed to regenerate public export link.');
	}
};
