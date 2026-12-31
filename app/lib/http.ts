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
  const hostname = new URL(request.url).hostname.replace(/^\[|\]$/g, '');
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

export function isLocalTestRequest(request: Request, stage: unknown) {
  return (stage === 'local' || stage === 'e2e') && isLoopbackRequest(request);
}

export type BoundedJsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: 'too_large' | 'invalid_json' };

export async function readBoundedJsonBody(request: Request, maxBytes: number): Promise<BoundedJsonBodyResult> {
  const declaredLength = request.headers.get('content-length');
  if (declaredLength && /^\d+$/.test(declaredLength) && Number(declaredLength) > maxBytes) {
    return { ok: false, reason: 'too_large' };
  }

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, reason: 'invalid_json' };
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: 'too_large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'invalid_json' };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) as unknown };
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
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
