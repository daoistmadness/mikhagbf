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
