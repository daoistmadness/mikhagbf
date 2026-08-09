import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { buildReadinessReport } from '$lib/server/services/readiness-service';

export const GET: RequestHandler = async ({ platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  return json(await buildReadinessReport(getDb(env), locals.user!.id));
};
