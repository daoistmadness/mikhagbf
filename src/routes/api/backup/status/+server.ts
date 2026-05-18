import { json, type RequestHandler } from '@sveltejs/kit';
import { getBackupStatus } from '$lib/server/services/backup-service';

export const GET: RequestHandler = async ({ platform }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
	}

	return json(await getBackupStatus(env));
};
