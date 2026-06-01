import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import * as v from 'valibot';
import { summonCreateSchema, summonDeleteSchema, summonUpdateSchema } from '$lib/server/validation/registry';
import { createSummon, deleteSummon, listSummons, updateSummon } from '$lib/server/services/summons-service';
import { respond } from '$lib/server/services/service-response';

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

export const GET: RequestHandler = async ({ url, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const userId = locals.user!.id;
  return respond(await listSummons(getDb(env), userId, {
    limit: Number(url.searchParams.get('limit')) || 50,
    offset: Number(url.searchParams.get('offset')) || 0,
    element: url.searchParams.get('element'),
    series: url.searchParams.get('series'),
    ownedOnly: url.searchParams.get('owned') === 'true',
    name: url.searchParams.get('name')?.trim()
  }));
};

export const POST: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const body = await readJson(request);
  const result = v.safeParse(summonCreateSchema, body);
  if (!result.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);

  return respond(await createSummon(getDb(env), result.output));
};

export const PUT: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const body = await readJson(request) as any;
  const result = v.safeParse(summonUpdateSchema, body);
  if (!result.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);

  const forbidden = ['stars', 'transcendence_level', 'transcendenceLevel', 'notes', 'is_owned'];
  for (const key of forbidden) {
    if (body && key in body) {
      return apiError(400, 'VALIDATION_ERROR', `Field "${key}" must be managed via the copy endpoint.`);
    }
  }

  return respond(await updateSummon(getDb(env), result.output));
};

export const DELETE: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const body = await readJson(request);
  const result = v.safeParse(summonDeleteSchema, body);
  if (!result.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);

  return respond(await deleteSummon(getDb(env), result.output));
};
