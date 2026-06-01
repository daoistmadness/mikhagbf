import { json, type RequestHandler } from '@sveltejs/kit';
import { restoreDatabaseBackup, type RestoreRequest } from '$lib/server/services/backup-service';

export const POST: RequestHandler = async ({ request, platform, locals }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
	}

	let body: RestoreRequest;
	try {
		body = (await request.json()) as RestoreRequest;
	} catch {
		return json({ success: false, error: 'Request body must be valid JSON.' }, { status: 400 });
	}

	try {
		const result = await restoreDatabaseBackup(env, locals.user!.id, body);
		return json(result.body, { status: result.status });
	} catch (error) {
		console.error('[backup/import] restore failed', error);
		return json(
			{
				success: false,
				error: error instanceof Error ? error.message : 'Database restore failed.'
			},
			{ status: 500 }
		);
	}
};
