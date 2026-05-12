import { and, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { weaponCopies } from '../../../../../../../schema';

export const DELETE: RequestHandler = async ({ params, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const weaponId = parseInt(params.id ?? '');
  const stars = parseInt(params.stars ?? '');

  if (isNaN(weaponId) || isNaN(stars) || stars < 0 || stars > 5) {
    return json({ error: 'Invalid weapon ID or stars.' }, { status: 400 });
  }

  const db = getDb(env);
  const deleted = await db
    .delete(weaponCopies)
    .where(and(eq(weaponCopies.weaponId, weaponId), eq(weaponCopies.stars, stars)))
    .returning();

  if (deleted.length === 0) {
    return json({ error: 'Weapon copy not found.' }, { status: 404 });
  }

  return json({ data: { id: deleted[0].id, message: 'Copy removed' } });
};
