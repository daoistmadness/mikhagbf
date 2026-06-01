import { json, redirect, type Handle } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import {
	AUTH_SESSION_COOKIE,
	clearSessionCookie,
	refreshSession,
	shouldRefreshSession,
	validateSession
} from '$lib/server/auth';

const PUBLIC_PAGE_PREFIXES = ['/login', '/welcome', '/share'];
const PUBLIC_API_PATHS = new Set(['/api/auth/register', '/api/auth/set-pin', '/api/auth/login']);

function isPublicPath(pathname: string) {
	if (PUBLIC_API_PATHS.has(pathname)) return true;
	return PUBLIC_PAGE_PREFIXES.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isApiPath(pathname: string) {
	return pathname === '/api' || pathname.startsWith('/api/');
}

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = null;

	if (isPublicPath(event.url.pathname)) {
		return resolve(event);
	}

	const env = event.platform?.env;
	if (!env?.DB) {
		if (isApiPath(event.url.pathname)) {
			return json({ error: 'D1 binding "DB" is not configured.', code: 'INTERNAL_ERROR' }, { status: 500 });
		}
		return resolve(event);
	}

	const db = getDb(env);
	const sessionId = event.cookies.get(AUTH_SESSION_COOKIE);
	const user = sessionId ? await validateSession(db, sessionId) : null;

	if (!user) {
		if (sessionId) clearSessionCookie(event.cookies);
		if (isApiPath(event.url.pathname)) {
			return json({ error: 'Authentication required.', code: 'UNAUTHORIZED' }, { status: 401 });
		}
		throw redirect(302, event.url.pathname === '/' ? '/welcome' : '/login');
	}

	if (shouldRefreshSession(user.session)) {
		await refreshSession(db, user.session.id);
	}

	event.locals.user = user;
	return resolve(event);
};
