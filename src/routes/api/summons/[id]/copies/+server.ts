import { and, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { summonCopies } from '../../../../../../schema';

export const GET: RequestHandler = async ({ params, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const id = parseInt(params.id ?? '');
  if (isNaN(id)) {
    return json({ error: 'Invalid summon ID.' }, { status: 400 });
  }

  const db = getDb(env);
  const copies = await db
    .select()
    .from(summonCopies)
    .where(eq(summonCopies.summonId, id))
    .orderBy(summonCopies.stars);

  return json({ data: copies });
};

export const POST: RequestHandler = async ({ params, request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const summonId = parseInt(params.id ?? '');
  if (isNaN(summonId)) {
    return json({ error: 'Invalid summon ID.' }, { status: 400 });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const { stars, quantity, notes } = body;

  if (typeof stars !== 'number' || stars < 0 || stars > 5) {
    return json({ error: 'Invalid stars value (0-5).' }, { status: 400 });
  }

  const db = getDb(env);

  // If quantity is 0 or less, treat as a deletion
  if (typeof quantity === 'number' && quantity <= 0) {
    await db
      .delete(summonCopies)
      .where(and(eq(summonCopies.summonId, summonId), eq(summonCopies.stars, stars)));
    return json({ message: 'Copy removed', data: null });
  }

  if (typeof quantity !== 'number' || quantity < 1) {
    return json({ error: 'Quantity must be at least 1.' }, { status: 400 });
  }

  // Upsert Logic
  const result = await db
    .insert(summonCopies)
    .values({
      summonId,
      stars,
      quantity,
      notes: notes ?? '',
      updatedAt: Date.now()
    })
    .onConflictDoUpdate({
      target: [summonCopies.summonId, summonCopies.stars],
      set: {
        quantity,
        notes: notes ?? '',
        updatedAt: Date.now()
      }
    })
    .returning();

  return json({ data: result[0] });
};
