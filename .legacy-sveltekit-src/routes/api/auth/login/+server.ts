import type { RequestHandler } from './$types';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { isValidPin, isValidToken, loginWithTokenAndPin, setSessionCookie } from '$lib/server/auth';
import { checkLoginRateLimit, resetLoginRateLimit } from '$lib/server/rate-limiter';

const INVALID_LOGIN_MESSAGE = 'Invalid token or PIN.';

async function readJson(request: Request) {
	try {
		return await request.json();
	} catch {
		return null;
	}
}

export const POST: RequestHandler = async ({ cookies, platform, request, getClientAddress }) => {
	const env = platform?.env;
	if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

	const ip = getClientAddress();
	const db = getDb(env);

	// Check rate limit before any DB auth query
	const { allowed } = await checkLoginRateLimit(db, ip);
	if (!allowed) {
		return apiError(429, 'RATE_LIMITED', 'Too many failed login attempts. Try again in 15 minutes.');
	}

	const body = await readJson(request);
	const token = (body as { token?: unknown } | null)?.token;
	const pin = (body as { pin?: unknown } | null)?.pin;

	if (!isValidToken(token) || !isValidPin(pin)) {
		return apiError(401, 'UNAUTHORIZED', INVALID_LOGIN_MESSAGE);
	}

	try {
		const session = await loginWithTokenAndPin(db, token, pin);
		if (!session) return apiError(401, 'UNAUTHORIZED', INVALID_LOGIN_MESSAGE);

		// Successful login — reset rate limit counter
		await resetLoginRateLimit(db, ip);

		setSessionCookie(cookies, session.id);
		return apiOk({ message: 'Logged in.' });
	} catch (error) {
		console.error('Failed to log in', error);
		return apiError(500, 'INTERNAL_ERROR', 'Failed to log in.');
	}
};
