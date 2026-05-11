import { and, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { weaponCopies } from '../../../../../../schema';

export const GET: RequestHandler = async ({ params, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const id = parseInt(params.id ?? '');
  if (isNaN(id)) {
    return json({ error: 'Invalid weapon ID.' }, { status: 400 });
  }

  const db = getDb(env);
  const copies = await db
    .select()
    .from(weaponCopies)
    .where(eq(weaponCopies.weaponId, id))
    .orderBy(weaponCopies.stars);

  return json({ data: copies });
};

export const POST: RequestHandler = async ({ params, request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const weaponId = parseInt(params.id ?? '');
  if (isNaN(weaponId)) {
    return json({ error: 'Invalid weapon ID.' }, { status: 400 });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const { stars, quantity, awakeningType, awakeningLevel, notes } = body;

  if (typeof stars !== 'number' || stars < 0 || stars > 6) {
    return json({ error: 'Invalid stars value (0-6).' }, { status: 400 });
  }

  const db = getDb(env);

  // If quantity is 0 or less, treat as a deletion
  if (typeof quantity === 'number' && quantity <= 0) {
    await db
      .delete(weaponCopies)
      .where(and(eq(weaponCopies.weaponId, weaponId), eq(weaponCopies.stars, stars)));
    return json({ message: 'Copy removed', data: null });
  }

  if (typeof quantity !== 'number' || quantity < 1) {
    return json({ error: 'Quantity must be at least 1.' }, { status: 400 });
  }

  // Upsert Logic
  const result = await db
    .insert(weaponCopies)
    .values({
      weaponId,
      stars,
      quantity,
      awakeningType: awakeningType ?? 'None',
      awakeningLevel: awakeningLevel ?? 0,
      notes: notes ?? '',
      updatedAt: Date.now()
    })
    .onConflictDoUpdate({
      target: [weaponCopies.weaponId, weaponCopies.stars],
      set: {
        quantity,
        awakeningType: awakeningType ?? 'None',
        awakeningLevel: awakeningLevel ?? 0,
        notes: notes ?? '',
        updatedAt: Date.now()
      }
    })
    .returning();

  return json({ data: result[0] });
};
