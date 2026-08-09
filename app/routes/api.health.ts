import { sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { apiOk, apiError } from '../lib/api-response';

export const EXPORT_SCHEMA_VERSION = '2.2.0';
export const BACKUP_SCHEMA_VERSION = 9;

export async function GET(request: Request, env: any) {
  const dbBindingExists = !!env?.DB;
  let dbQuerySucceeds = false;
  let dbError: string | null = null;

  if (dbBindingExists) {
    try {
      const db = getDb(env.DB);
      await db.run(sql`SELECT 1`);
      dbQuerySucceeds = true;
    } catch (err: any) {
      dbError = err.message || String(err);
    }
  }

  const status = dbBindingExists && dbQuerySucceeds ? 'healthy' : 'unhealthy';
  const httpStatus = status === 'healthy' ? 200 : 500;

  return Response.json(
    {
      status,
      environment: 'development',
      public_site_url: 'http://localhost:3000',
      d1_binding_exists: dbBindingExists,
      db_query_succeeds: dbQuerySucceeds,
      db_error: dbError,
      versions: {
        export_schema_version: EXPORT_SCHEMA_VERSION,
        backup_schema_version: BACKUP_SCHEMA_VERSION
      }
    },
    { status: httpStatus }
  );
}
