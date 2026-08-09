import {
  AUTH_SESSION_COOKIE,
  PENDING_AUTH_COOKIE,
  PENDING_REGISTRATION_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  validateSession,
  type AppDb,
  type AuthUser
} from './auth';
import { parseCookies, serializeCookie } from '../middleware/context';

function secureCookies(request: Request) {
  return new URL(request.url).protocol === 'https:';
}

export function cookieHeader(
  request: Request,
  name: string,
  value: string,
  maxAge: number
) {
  return serializeCookie(name, value, {
    httpOnly: true,
    secure: secureCookies(request),
    sameSite: 'Strict',
    path: '/',
    maxAge
  });
}

export function deleteCookieHeader(request: Request, name: string) {
  return cookieHeader(request, name, '', 0);
}

export function getCookie(request: Request, name: string) {
  return parseCookies(request.headers.get('Cookie'))[name] ?? null;
}

/** SameSite cookies are a useful baseline, but mutations also reject an explicit foreign Origin. */
export function isSameOriginMutation(request: Request) {
  if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') return true;
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function isLoopbackRequest(request: Request) {
  const hostname = new URL(request.url).hostname;
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

export function pendingRegistrationCookie(request: Request, userId: string) {
  return cookieHeader(request, PENDING_AUTH_COOKIE, userId, PENDING_REGISTRATION_TTL_SECONDS);
}

export function sessionCookie(request: Request, sessionId: string) {
  return cookieHeader(request, AUTH_SESSION_COOKIE, sessionId, SESSION_TTL_SECONDS);
}

export function clearSessionCookie(request: Request) {
  return deleteCookieHeader(request, AUTH_SESSION_COOKIE);
}

export function clearPendingRegistrationCookie(request: Request) {
  return deleteCookieHeader(request, PENDING_AUTH_COOKIE);
}

export async function getAuthenticatedUser(db: AppDb, request: Request): Promise<AuthUser | null> {
  const sessionId = getCookie(request, AUTH_SESSION_COOKIE);
  return sessionId ? validateSession(db, sessionId) : null;
}
