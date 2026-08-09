import { createFileRoute } from '@tanstack/react-router';
import { sql } from 'drizzle-orm';
import { getDb } from '../../db/client';
import { applySecurityHeaders } from '../../middleware/context';
import { getRuntimeEnv } from '../../lib/runtime';

export const EXPORT_SCHEMA_VERSION = '2.2.0';
export const BACKUP_SCHEMA_VERSION = 9;

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const env = getRuntimeEnv();
        const dbBindingExists = Boolean(env.DB);
        let dbQuerySucceeds = false;
        let dbError: string | null = null;

        if (env.DB) {
          try {
            await getDb(env.DB).run(sql`SELECT 1`);
            dbQuerySucceeds = true;
          } catch (error) {
            dbError = error instanceof Error ? error.message : String(error);
          }
        }

        const healthy = dbBindingExists && dbQuerySucceeds;
        const response = Response.json({
          status: healthy ? 'healthy' : 'unhealthy',
          environment: import.meta.env.DEV ? 'development' : 'production',
          public_site_url: env.PUBLIC_SITE_URL ?? null,
          d1_binding_exists: dbBindingExists,
          db_query_succeeds: dbQuerySucceeds,
          db_error: dbError,
          queryParam: new URL(request.url).searchParams.get('testParam'),
          versions: {
            export_schema_version: EXPORT_SCHEMA_VERSION,
            backup_schema_version: BACKUP_SCHEMA_VERSION
          }
        }, { status: healthy ? 200 : 500 });
        applySecurityHeaders(response.headers);
        return response;
      }
    }
  }
});
