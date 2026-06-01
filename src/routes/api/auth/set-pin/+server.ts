import type { RequestHandler } from './$types';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import {
	PENDING_AUTH_COOKIE,
	clearPendingRegistrationCookie,
	isValidPin,
	setSessionCookie,
	setUserPin
} from '$lib/server/auth';
import { seedNewUser } from '$lib/server/services/registration-service';

async function readJson(request: Request) {
	try {
		return await request.json();
	} catch {
		return null;
	}
}

export const POST: RequestHandler = async ({ cookies, platform, request }) => {
	const env = platform?.env;
	if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

	const userId = cookies.get(PENDING_AUTH_COOKIE);
	if (!userId) return apiError(401, 'UNAUTHORIZED', 'Registration session expired.');

	const body = await readJson(request);
	if (!isValidPin((body as { pin?: unknown } | null)?.pin)) {
		return apiError(400, 'VALIDATION_ERROR', 'PIN must be 4 to 8 digits.');
	}

	try {
		const db = getDb(env);
		const session = await setUserPin(db, userId, (body as { pin: string }).pin);
		if (!session) return apiError(401, 'UNAUTHORIZED', 'Registration session expired.');

		await seedNewUser(db, userId);

		clearPendingRegistrationCookie(cookies);
		setSessionCookie(cookies, session.id);
		return apiOk({ message: 'PIN set.' });
	} catch (error) {
		console.error('Failed to set PIN', error);
		return apiError(500, 'INTERNAL_ERROR', 'Failed to set PIN.');
	}
};
