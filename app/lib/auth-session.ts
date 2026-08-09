import type { D1Database } from '@cloudflare/workers-types';
import { getDb } from '../db/client';
import type { AppDb, AuthUser } from './auth';
import { resolveSession } from './auth-session-core';
import { getRuntimeEnv, type RuntimeEnv } from './runtime';

export type ResolvedAuthSession = {
  env: RuntimeEnv & { DB: D1Database };
  db: AppDb;
  user: AuthUser;
};

/** Resolve the current Worker request directly through its D1 binding. */
export async function resolveAuthenticatedSession(request: Request): Promise<ResolvedAuthSession | null> {
  const env = getRuntimeEnv();
  if (!env.DB) throw new Error('D1 binding "DB" is not configured.');

  const db = getDb(env.DB);
  const user = await resolveSession(db, request);
  return user ? { env: env as RuntimeEnv & { DB: D1Database }, db, user } : null;
}
