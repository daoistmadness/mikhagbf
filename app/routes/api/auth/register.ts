import { createFileRoute } from '@tanstack/react-router';
import { getDb } from '../../../db/client';
import { apiError, apiOk } from '../../../lib/api-response';
import { registerUser } from '../../../lib/auth';
import { isSameOriginMutation, pendingRegistrationCookie } from '../../../lib/http';
import { getRuntimeEnv } from '../../../lib/runtime';

export const Route = createFileRoute('/api/auth/register')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOriginMutation(request)) return apiError(403, 'FORBIDDEN', 'Cross-origin mutation rejected.');
        const env = getRuntimeEnv();
        if (!env.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

        try {
          const result = await registerUser(getDb(env.DB));
          const response = apiOk({ token: result.token, message: 'Save this token. It cannot be recovered.' }, 201);
          response.headers.append('Set-Cookie', pendingRegistrationCookie(request, result.userId));
          return response;
        } catch (error) {
          console.error('Failed to register user', error);
          return apiError(500, 'INTERNAL_ERROR', 'Failed to create account.');
        }
      }
    }
  }
});
