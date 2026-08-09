import { sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { getRequestId, inferStage, logStructuredEvent } from '../lib/observability';

export const EXPORT_SCHEMA_VERSION = '2.2.0';
export const BACKUP_SCHEMA_VERSION = 9;

export async function GET(request: Request, env: any) {
  const startedAt = Date.now();
  const requestId = getRequestId(request);
  const publicSiteUrl = typeof env?.PUBLIC_SITE_URL === 'string' ? env.PUBLIC_SITE_URL : undefined;
  const dbBindingExists = !!env?.DB;
  let dbQuerySucceeds = false;

  if (dbBindingExists) {
    try {
      const db = getDb(env.DB);
      await db.run(sql`SELECT 1`);
      dbQuerySucceeds = true;
    } catch (err: any) {
      logStructuredEvent('health.d1_check_failed', {
        route: '/api/health',
        method: 'GET',
        request_id: requestId,
        stage: inferStage(publicSiteUrl),
        duration_ms: Date.now() - startedAt,
        operation: 'd1_health_query',
        error_type: err instanceof Error ? err.name : 'unknown'
      });
    }
  }

  const status = dbBindingExists && dbQuerySucceeds ? 'healthy' : 'unhealthy';
  const httpStatus = status === 'healthy' ? 200 : 500;

  return Response.json(
    {
      status,
      environment: inferStage(publicSiteUrl),
      public_site_url: publicSiteUrl ?? null,
      request_id: requestId,
      application_version: 'unversioned',
      d1_binding_exists: dbBindingExists,
      db_query_succeeds: dbQuerySucceeds,
      db_error: dbQuerySucceeds ? null : 'D1 health check failed.',
      versions: {
        export_schema_version: EXPORT_SCHEMA_VERSION,
        backup_schema_version: BACKUP_SCHEMA_VERSION
      }
    },
    { status: httpStatus }
  );
}
