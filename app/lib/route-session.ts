import { createIsomorphicFn } from '@tanstack/react-start';
import { getStartContext } from '@tanstack/start-storage-context';

export type RouteSessionState =
  | { status: 'authenticated' }
  | { status: 'anonymous' }
  | { status: 'error' };

export type SessionResolver = (request: Request) => Promise<unknown | null>;

/** Small injectable boundary used to keep route-session behavior host-independent and testable. */
export async function resolveRouteSessionForRequest(
  request: Request,
  resolve: SessionResolver
): Promise<RouteSessionState> {
  try {
    return (await resolve(request)) ? { status: 'authenticated' } : { status: 'anonymous' };
  } catch {
    return { status: 'error' };
  }
}

export const resolveRouteSession = createIsomorphicFn()
  .client(async (): Promise<RouteSessionState> => {
    const response = await fetch('/api/auth/session', { cache: 'no-store' });
    if (response.ok) return { status: 'authenticated' };
    if (response.status === 401) return { status: 'anonymous' };
    return { status: 'error' };
  })
  .server(async (): Promise<RouteSessionState> => {
    const request = getStartContext({ throwIfNotFound: false })?.request;
    if (!(request instanceof Request)) return { status: 'error' };

    const { resolveAuthenticatedSession } = await import('./auth-session');
    return resolveRouteSessionForRequest(request, resolveAuthenticatedSession);
  });
