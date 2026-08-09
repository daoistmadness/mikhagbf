import { createFileRoute } from '@tanstack/react-router';
import { authenticateRequest } from '../../../lib/route-auth';
import { buildDatabaseBackup } from '../../../lib/services/backup';

export const Route = createFileRoute('/api/backup/export')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;

        const backup = await buildDatabaseBackup(auth.env, auth.user.id);
        const timestamp = backup.meta.generated_at.replace(/[:.]/g, '-');
        return new Response(JSON.stringify(backup, null, 2), {
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'content-disposition': `attachment; filename="mikhagbf-d1-backup-${timestamp}.json"`,
            'Cache-Control': 'private, no-store'
          }
        });
      }
    }
  }
});
