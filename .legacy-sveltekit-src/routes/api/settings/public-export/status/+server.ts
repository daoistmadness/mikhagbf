import type { RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { getPublicExportStatus } from '$lib/server/services/public-export-service';

export const GET: RequestHandler = async ({ platform, locals, url }) => {
	const env = platform?.env;
	if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

	const db = getDb(env);
	const userId = locals.user!.id;
	
	try {
		const status = await getPublicExportStatus(db, userId, url.origin);
		return apiOk(status);
	} catch (error) {
		console.error('Failed to get public export status', error);
		return apiError(500, 'INTERNAL_ERROR', 'Failed to get public export status.');
	}
};
