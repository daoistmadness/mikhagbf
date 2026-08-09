import { getAuthenticatedUser } from './http';
import type { AppDb, AuthUser } from './auth';

/** Resolve a request's session without depending on the request hostname or Worker globals. */
export function resolveSession(db: AppDb, request: Request): Promise<AuthUser | null> {
  return getAuthenticatedUser(db, request);
}
