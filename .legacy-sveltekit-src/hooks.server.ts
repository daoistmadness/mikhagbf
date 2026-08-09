import { json, redirect, type Handle } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import {
	AUTH_SESSION_COOKIE,
	clearSessionCookie,
	refreshSession,
	shouldRefreshSession,
	validateSession
} from '$lib/server/auth';

const PUBLIC_PAGE_PREFIXES = ['/login', '/welcome', '/share', '/landing', '/gbf', '/setups', '/sitemap.xml', '/robots.txt'];
const PUBLIC_API_PATHS = new Set(['/api/auth/register', '/api/auth/set-pin', '/api/auth/login', '/api/health']);
const SECURITY_HEADERS = new Headers({
	'Content-Security-Policy':
		"default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; img-src 'self' data: https:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'",
	'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
	'X-Frame-Options': 'DENY',
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Cross-Origin-Resource-Policy': 'same-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
});

function isPublicPath(pathname: string) {
	if (PUBLIC_API_PATHS.has(pathname)) return true;
	return PUBLIC_PAGE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isApiPath(pathname: string) {
	return pathname === '/api' || pathname.startsWith('/api/');
}

function applySecurityHeaders(response: Response) {
	for (const [key, value] of SECURITY_HEADERS) {
		response.headers.set(key, value);
	}

	return response;
}

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = null;

	const env = event.platform?.env;
	if (env?.DB) {
		const db = getDb(env);
		const sessionId = event.cookies.get(AUTH_SESSION_COOKIE);
		const user = sessionId ? await validateSession(db, sessionId) : null;

		if (user) {
			event.locals.user = user;
			if (shouldRefreshSession(user.session)) {
				await refreshSession(db, user.session.id);
			}

			// Route guard: Redirect authenticated users away from login/welcome to the home dashboard
			if (event.url.pathname === '/login' || event.url.pathname === '/welcome') {
				throw redirect(302, '/');
			}
		}
	}

	const resolveWithSecurityHeaders = async () => applySecurityHeaders(await resolve(event));

	if (isPublicPath(event.url.pathname)) {
		return resolveWithSecurityHeaders();
	}

	if (!env?.DB) {
		if (isApiPath(event.url.pathname)) {
			return applySecurityHeaders(
				json({ error: 'D1 binding "DB" is not configured.', code: 'INTERNAL_ERROR' }, { status: 500 })
			);
		}
		return resolveWithSecurityHeaders();
	}

	if (!event.locals.user) {
		const sessionId = event.cookies.get(AUTH_SESSION_COOKIE);
		const hasSession = Boolean(sessionId);
		if (sessionId) clearSessionCookie(event.cookies);
		if (isApiPath(event.url.pathname)) {
			return json({ error: 'Authentication required.', code: 'UNAUTHORIZED' }, { status: 401 });
		}

		const redirectUrl = event.url.pathname === '/'
			? '/landing'
			: `/login${hasSession ? '?expired=1' : ''}`;
		throw redirect(302, redirectUrl);
	}

	return resolveWithSecurityHeaders();
};
