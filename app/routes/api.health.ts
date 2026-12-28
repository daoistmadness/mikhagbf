import { sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { getRequestId, logStructuredEvent } from '../lib/observability';
import { isDeploymentStage, isRuntimeIdentityValid, resolveDeploymentStage } from '../lib/runtime-identity';

export const EXPORT_SCHEMA_VERSION = '2.2.0';
export const BACKUP_SCHEMA_VERSION = 9;

export async function GET(request: Request, env: any) {
  const startedAt = Date.now();
  const requestId = getRequestId(request);
  const publicSiteUrl = typeof env?.PUBLIC_SITE_URL === 'string' ? env.PUBLIC_SITE_URL : undefined;
  const environment = resolveDeploymentStage(env?.DEPLOYMENT_STAGE, publicSiteUrl);
  const runtimeConfigValid = isDeploymentStage(environment) && isRuntimeIdentityValid(environment, publicSiteUrl);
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
        stage: environment,
        duration_ms: Date.now() - startedAt,
        operation: 'd1_health_query',
        error_type: err instanceof Error ? err.name : 'unknown'
      }, 'error');
    }
  }

  const status = dbBindingExists && dbQuerySucceeds && runtimeConfigValid ? 'healthy' : 'unhealthy';
  const httpStatus = status === 'healthy' ? 200 : 500;

  return Response.json(
    {
      status,
      environment,
      public_site_url: publicSiteUrl ?? null,
      runtime_config_valid: runtimeConfigValid,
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
