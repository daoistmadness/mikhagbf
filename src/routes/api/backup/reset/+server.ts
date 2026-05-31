import type { RequestHandler } from '@sveltejs/kit';
import { apiError, apiOk } from '$lib/server/api-response';
import {
	CLEAR_COPY_STATE_CONFIRMATION,
	SEED_DUMMY_DATA_CONFIRMATION,
	resetDatabaseCopyState,
	seedDatabaseDummyData,
	type ResetRequest
} from '$lib/server/services/backup-service';

export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
	}

	let body: ResetRequest;
	try {
		body = (await request.json()) as ResetRequest;
	} catch {
		return apiError(400, 'VALIDATION_ERROR', 'Request body must be valid JSON.');
	}

	if (body.action !== 'clear' && body.action !== 'seed') {
		return apiError(400, 'VALIDATION_ERROR', 'Action must be either "clear" or "seed".');
	}

	const expectedConfirmation =
		body.action === 'clear' ? CLEAR_COPY_STATE_CONFIRMATION : SEED_DUMMY_DATA_CONFIRMATION;
	if (body.confirmation !== expectedConfirmation) {
		return apiError(400, 'VALIDATION_ERROR', `Type ${expectedConfirmation} to continue.`);
	}

	try {
		const result = body.action === 'clear'
			? await resetDatabaseCopyState(env)
			: await seedDatabaseDummyData(env);
		return apiOk(result);
	} catch (error) {
		console.error('[backup/reset] operation failed', error);
		return apiError(
			500,
			'INTERNAL_ERROR',
			error instanceof Error ? error.message : 'Database reset operation failed.'
		);
	}
};
