import type { D1Database } from '@cloudflare/workers-types';
import { apiError } from './api-response';
import { isSameOriginMutation } from './http';
import type { AppDb, AuthUser } from './auth';
import type { RuntimeEnv } from './runtime';
import { resolveAuthenticatedSession } from './auth-session';
export { isAdministrator, requireAdministrator } from './admin-auth';
import { isAdministrator, requireAdministrator } from './admin-auth';

export type AuthenticatedRouteContext = {
  env: RuntimeEnv & { DB: D1Database };
  db: AppDb;
  user: AuthUser;
};

export async function authenticateRequest(request: Request): Promise<AuthenticatedRouteContext | Response> {
  if (!isSameOriginMutation(request)) return apiError(403, 'FORBIDDEN', 'Cross-origin mutation rejected.');
  try {
    const auth = await resolveAuthenticatedSession(request);
    if (!auth) return apiError(401, 'UNAUTHORIZED', 'Authentication required.');
    return auth;
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Authentication service unavailable.');
  }
}
