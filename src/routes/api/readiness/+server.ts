import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { buildReadinessReport } from '$lib/server/services/readiness-service';

export const GET: RequestHandler = async ({ platform }) => {
  const env = platform?.env;
  if (!env?.DB) return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });

  return json(await buildReadinessReport(getDb(env)));
};
