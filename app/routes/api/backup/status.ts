import { createFileRoute } from '@tanstack/react-router';
import { authenticateRequest } from '../../../lib/route-auth';
import { getBackupStatus } from '../../../lib/services/backup';

export const Route = createFileRoute('/api/backup/status')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;
        return Response.json(await getBackupStatus(auth.env, auth.user.id), {
          headers: { 'Cache-Control': 'private, no-store' }
        });
      }
    }
  }
});
