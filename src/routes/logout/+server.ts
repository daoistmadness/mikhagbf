import { redirect, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { AUTH_SESSION_COOKIE, clearSessionCookie, deleteSession } from '$lib/server/auth';

export const POST: RequestHandler = async ({ cookies, platform }) => {
	const env = platform?.env;
	if (env?.DB) {
		const sessionId = cookies.get(AUTH_SESSION_COOKIE);
		if (sessionId) {
			await deleteSession(getDb(env), sessionId);
		}
	}

	clearSessionCookie(cookies);
	throw redirect(303, '/login?logged_out=1');
};
