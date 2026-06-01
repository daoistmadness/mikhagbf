import { and, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { summonCopies } from '../../../../../../../schema';

export const DELETE: RequestHandler = async ({ params, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const summonId = parseInt(params.id ?? '');
  const stars = parseInt(params.stars ?? '');

  if (isNaN(summonId) || isNaN(stars) || stars < 0 || stars > 5) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid summon ID or stars.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  const deleted = await db
    .delete(summonCopies)
    .where(and(eq(summonCopies.userId, userId), eq(summonCopies.summonId, summonId), eq(summonCopies.stars, stars)))
    .returning();

  if (deleted.length === 0) {
    return apiError(404, 'NOT_FOUND', 'Summon copy not found.');
  }

  return json({ data: { id: deleted[0].id, message: 'Copy removed' } });
};
