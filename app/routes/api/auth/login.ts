import { createFileRoute } from '@tanstack/react-router';
import { getDb } from '../../../db/client';
import { apiError, apiOk } from '../../../lib/api-response';
import { isValidPin, isValidToken, loginWithTokenAndPin } from '../../../lib/auth';
import { isSameOriginMutation, sessionCookie } from '../../../lib/http';
import { getClientIp, getRuntimeEnv } from '../../../lib/runtime';
import { checkLoginRateLimit, resetLoginRateLimit } from '../../../lib/services/rate-limiter';

const INVALID_LOGIN_MESSAGE = 'Invalid token or PIN.';

export const Route = createFileRoute('/api/auth/login')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOriginMutation(request)) return apiError(403, 'FORBIDDEN', 'Cross-origin mutation rejected.');
        const env = getRuntimeEnv();
        if (!env.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

        const db = getDb(env.DB);
        const ip = getClientIp(request);
        const { allowed } = await checkLoginRateLimit(db, ip);
        if (!allowed) return apiError(429, 'RATE_LIMITED', 'Too many failed login attempts. Try again in 15 minutes.');

        let body: { token?: unknown; pin?: unknown } | null = null;
        try {
          body = await request.json() as { token?: unknown; pin?: unknown };
        } catch {
          body = null;
        }
        if (!isValidToken(body?.token) || !isValidPin(body?.pin)) {
          return apiError(401, 'UNAUTHORIZED', INVALID_LOGIN_MESSAGE);
        }

        try {
          const session = await loginWithTokenAndPin(db, body.token, body.pin);
          if (!session) return apiError(401, 'UNAUTHORIZED', INVALID_LOGIN_MESSAGE);

          await resetLoginRateLimit(db, ip);
          const response = apiOk({ message: 'Logged in.' });
          response.headers.append('Set-Cookie', sessionCookie(request, session.id));
          return response;
        } catch (error) {
          console.error('Failed to log in', error);
          return apiError(500, 'INTERNAL_ERROR', 'Failed to log in.');
        }
      }
    }
  }
});
