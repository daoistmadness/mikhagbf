import type { D1Database } from '@cloudflare/workers-types';
import { getDb } from '../db/client';
import { apiError } from './api-response';
import { getAuthenticatedUser, isSameOriginMutation } from './http';
import type { AppDb, AuthUser } from './auth';
import { getRuntimeEnv, type RuntimeEnv } from './runtime';

export type AuthenticatedRouteContext = {
  env: RuntimeEnv & { DB: D1Database };
  db: AppDb;
  user: AuthUser;
};

export async function authenticateRequest(request: Request): Promise<AuthenticatedRouteContext | Response> {
  if (!isSameOriginMutation(request)) return apiError(403, 'FORBIDDEN', 'Cross-origin mutation rejected.');
  const env = getRuntimeEnv();
  if (!env.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const db = getDb(env.DB);
  const user = await getAuthenticatedUser(db, request);
  if (!user) return apiError(401, 'UNAUTHORIZED', 'Authentication required.');

  return { env: env as RuntimeEnv & { DB: D1Database }, db, user };
}
