import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import * as v from 'valibot';
import { weaponCreateSchema, weaponDeleteSchema, weaponUpdateSchema } from '$lib/server/validation/registry';
import { createWeapon, deleteWeapon, listWeapons, updateWeapon } from '$lib/server/services/weapons-service';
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
  return respond(await listWeapons(getDb(env), userId, {
    limit: Number(url.searchParams.get('limit')) || 50,
    offset: Number(url.searchParams.get('offset')) || 0,
    element: url.searchParams.get('element'),
    series: url.searchParams.get('series'),
    type: url.searchParams.get('type'),
    ownedOnly: url.searchParams.get('owned') === 'true',
    name: url.searchParams.get('name')?.trim()
  }));
};

export const POST: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const body = await readJson(request);
  const result = v.safeParse(weaponCreateSchema, body);
  if (!result.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);

  return respond(await createWeapon(getDb(env), result.output));
};

export const PUT: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const body = await readJson(request) as any;
  const result = v.safeParse(weaponUpdateSchema, body);
  if (!result.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);

  const forbidden = ['stars', 'quantity', 'awakening_type', 'awakening_level', 'transcendence_level', 'transcendenceLevel', 'notes'];
  for (const key of forbidden) {
    if (body && key in body) {
      return apiError(400, 'VALIDATION_ERROR', `Field "${key}" must be updated via the copy management endpoint.`);
    }
  }

  return respond(await updateWeapon(getDb(env), result.output));
};

export const DELETE: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const body = await readJson(request);
  const result = v.safeParse(weaponDeleteSchema, body);
  if (!result.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);

  return respond(await deleteWeapon(getDb(env), result.output));
};
