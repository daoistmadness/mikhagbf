import type { RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { resetUserData } from '$lib/server/services/backup-service';

export const POST: RequestHandler = async ({ platform, locals, request }) => {
	const env = platform?.env;
	if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

	try {
		const body = await request.json() as any;
		if (body.confirmation !== 'RESET TO CLEAN SLATE') {
			return apiError(400, 'VALIDATION_ERROR', 'Confirmation phrase does not match.');
		}

		const db = getDb(env);
		await resetUserData(db, locals.user!.id);
		
		return apiOk({ success: true, message: 'Account data cleared.' });
	} catch (error) {
		console.error('Failed to clear account', error);
		return apiError(500, 'INTERNAL_ERROR', 'Failed to clear account.');
	}
};
