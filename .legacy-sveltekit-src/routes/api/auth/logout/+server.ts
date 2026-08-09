import type { RequestHandler } from './$types';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { AUTH_SESSION_COOKIE, clearSessionCookie, deleteSession } from '$lib/server/auth';

export const POST: RequestHandler = async ({ cookies, platform }) => {
	const env = platform?.env;
	if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

	const sessionId = cookies.get(AUTH_SESSION_COOKIE);
	if (sessionId) {
		await deleteSession(getDb(env), sessionId);
	}

	clearSessionCookie(cookies);
	return apiOk({ message: 'Logged out.' });
};
