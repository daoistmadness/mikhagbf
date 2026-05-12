import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { buildRosterExport } from '$lib/server/services/export-service';

export const GET: RequestHandler = async ({ platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  return json(await buildRosterExport(getDb(env)));
};
