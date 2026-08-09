import { type RequestHandler, json } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { sql } from 'drizzle-orm';
import { EXPORT_SCHEMA_VERSION } from '$lib/server/services/export-service';
import { BACKUP_SCHEMA_VERSION } from '$lib/server/services/backup-service';
import { env } from '$env/dynamic/public';
import { dev } from '$app/environment';

export const GET: RequestHandler = async ({ platform }) => {
	const dbBindingExists = !!platform?.env?.DB;
	let dbQuerySucceeds = false;
	let dbError: string | null = null;

	if (dbBindingExists) {
		try {
			const db = getDb(platform.env);
			// Run a basic select query to verify connection
			await db.run(sql`SELECT 1`);
			dbQuerySucceeds = true;
		} catch (err: any) {
			dbError = err.message || String(err);
		}
	}

	const status = dbBindingExists && dbQuerySucceeds ? 'healthy' : 'unhealthy';
	const httpStatus = status === 'healthy' ? 200 : 500;

	return json(
		{
			status,
			environment: dev ? 'development' : 'production',
			public_site_url: env.PUBLIC_SITE_URL || null,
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
};
