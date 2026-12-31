import { createFileRoute } from '@tanstack/react-router';
import { sql } from 'drizzle-orm';
import { getDb } from '../../db/client';
import { applySecurityHeaders } from '../../middleware/context';
import { getRuntimeEnv } from '../../lib/runtime';
import { isEphemeralCloudTestStage, isRuntimeIdentityValid, isRuntimeStage, resolveDeploymentStage } from '../../lib/runtime-identity';

export const EXPORT_SCHEMA_VERSION = '2.2.0';
export const BACKUP_SCHEMA_VERSION = 9;

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const env = getRuntimeEnv();
        const dbBindingExists = Boolean(env.DB);
        const environment = resolveDeploymentStage(env.DEPLOYMENT_STAGE, env.PUBLIC_SITE_URL);
        const runtimeConfigValid = isRuntimeStage(environment) && isRuntimeIdentityValid(environment, env.PUBLIC_SITE_URL, request.url);
        let dbQuerySucceeds = false;
        let dbError: string | null = null;
        let migrations: { count: number; latest: string | null; names: string[] } | undefined;

        if (env.DB) {
          try {
            await getDb(env.DB).run(sql`SELECT 1`);
            dbQuerySucceeds = true;
            if (isEphemeralCloudTestStage(environment)) {
              const result = await env.DB.prepare('SELECT name FROM "__alchemy_migrations" ORDER BY id ASC').all<{ name: string }>();
              const names = result.results.map((row) => row.name);
              migrations = { count: names.length, latest: names.at(-1) ?? null, names };
            }
          } catch {
            dbQuerySucceeds = false;
            dbError = 'D1 health check failed.';
            console.error('health.d1_check_failed');
          }
        }

        const healthy = dbBindingExists && dbQuerySucceeds && runtimeConfigValid;
        const response = Response.json({
          status: healthy ? 'healthy' : 'unhealthy',
          environment,
          public_site_url: env.PUBLIC_SITE_URL ?? null,
          runtime_config_valid: runtimeConfigValid,
          d1_binding_exists: dbBindingExists,
          db_query_succeeds: dbQuerySucceeds,
          db_error: dbError,
          queryParam: new URL(request.url).searchParams.get('testParam'),
          versions: {
            export_schema_version: EXPORT_SCHEMA_VERSION,
            backup_schema_version: BACKUP_SCHEMA_VERSION
          },
          ...(migrations ? { migrations } : {})
        }, { status: healthy ? 200 : 500 });
        applySecurityHeaders(response.headers);
        return response;
      }
    }
  }
});
