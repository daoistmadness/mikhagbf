import { json, type RequestHandler } from '@sveltejs/kit';
import { getBackupStatus } from '$lib/server/services/backup-service';
import { apiError } from '$lib/server/api-response';

export const GET: RequestHandler = async ({ platform, locals }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
	}

	return json(await getBackupStatus(env, locals.user!.id));
};
