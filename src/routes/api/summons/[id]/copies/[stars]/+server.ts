import { and, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { summonCopies } from '../../../../../../../schema';

export const DELETE: RequestHandler = async ({ params, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const summonId = parseInt(params.id ?? '');
  const stars = parseInt(params.stars ?? '');

  if (isNaN(summonId) || isNaN(stars) || stars < 0 || stars > 5) {
    return json({ error: 'Invalid summon ID or stars.' }, { status: 400 });
  }

  const db = getDb(env);
  const deleted = await db
    .delete(summonCopies)
    .where(and(eq(summonCopies.summonId, summonId), eq(summonCopies.stars, stars)))
    .returning();

  if (deleted.length === 0) {
    return json({ error: 'Summon copy not found.' }, { status: 404 });
  }

  return json({ data: { id: deleted[0].id, message: 'Copy removed' } });
};
