import { createFileRoute } from '@tanstack/react-router';
import { getDb } from '../../../db/client';
import { apiError, apiOk } from '../../../lib/api-response';
import { registerUser } from '../../../lib/auth';
import { pendingRegistrationCookie } from '../../../lib/http';
import { getRuntimeEnv } from '../../../lib/runtime';

export const Route = createFileRoute('/api/auth/register')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const env = getRuntimeEnv();
        if (!env.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

        try {
          let preferredUserId: string | undefined;
          try {
            const body = await request.json() as { preferredUserId?: unknown };
            if (typeof body?.preferredUserId === 'string') preferredUserId = body.preferredUserId;
          } catch {
            // Registration body is optional.
          }

          const result = await registerUser(getDb(env.DB), preferredUserId);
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
