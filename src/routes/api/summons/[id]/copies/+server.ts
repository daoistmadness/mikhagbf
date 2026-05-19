import { and, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { summonCopies } from '../../../../../../schema';

function badRequest(message: string) {
  return json({ error: message }, { status: 400 });
}

function normalizeTranscendenceLevel(body: Record<string, unknown>) {
  const value = body.transcendenceLevel ?? body.transcendence_level;
  if (value === undefined) return undefined;
  if (!Number.isInteger(value) || Number(value) < 0 || Number(value) > 5) {
    return null;
  }
  return Number(value);
}

export const GET: RequestHandler = async ({ params, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const id = parseInt(params.id ?? '');
  if (isNaN(id)) {
    return badRequest('Invalid summon ID.');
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
    return badRequest('Invalid summon ID.');
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return badRequest('Invalid JSON body.');
  }

  const { stars, quantity, notes } = body;
  const transcendenceLevel = normalizeTranscendenceLevel(body);

  if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 0 || stars > 5) {
    return badRequest('Invalid stars value (0-5).');
  }

  const db = getDb(env);

  // If quantity is 0 or less, treat as a deletion
  if (typeof quantity === 'number' && quantity <= 0) {
    await db
      .delete(summonCopies)
      .where(and(eq(summonCopies.summonId, summonId), eq(summonCopies.stars, stars)));
    return json({ message: 'Copy removed', data: null });
  }

  if (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 1)) {
    return badRequest('Quantity must be a positive integer, or 0 to remove the copy state.');
  }
  if (transcendenceLevel === null) {
    return badRequest('Transcendence level must be between 0 and 5.');
  }

  const existingRows = await db
    .select()
    .from(summonCopies)
    .where(and(eq(summonCopies.summonId, summonId), eq(summonCopies.stars, stars)))
    .limit(1);
  const existing = existingRows[0];
  const nextQuantity = quantity ?? existing?.quantity ?? 1;
  const nextTranscendenceLevel = transcendenceLevel ?? existing?.transcendenceLevel ?? 0;
  const nextNotes = notes !== undefined ? String(notes) : existing?.notes ?? '';
  const now = Date.now();

  const result = await db
    .insert(summonCopies)
    .values({
      summonId,
      stars,
      quantity: nextQuantity,
      transcendenceLevel: nextTranscendenceLevel,
      notes: nextNotes,
      updatedAt: now
    })
    .onConflictDoUpdate({
      target: [summonCopies.summonId, summonCopies.stars],
      set: {
        quantity: nextQuantity,
        transcendenceLevel: nextTranscendenceLevel,
        notes: nextNotes,
        updatedAt: now
      }
    })
    .returning();

  return json({ data: result[0] });
};
