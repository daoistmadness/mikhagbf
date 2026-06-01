import { json, type RequestHandler } from '@sveltejs/kit';
import { buildDatabaseBackup } from '$lib/server/services/backup-service';
import { apiError } from '$lib/server/api-response';

export const GET: RequestHandler = async ({ platform, locals }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
	}

	const backup = await buildDatabaseBackup(env, locals.user!.id);
	const timestamp = backup.meta.generated_at.replace(/[:.]/g, '-');

	return new Response(JSON.stringify(backup, null, 2), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'content-disposition': `attachment; filename="mikhagbf-d1-backup-${timestamp}.json"`
		}
	});
};
