import { and, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { awakeningTypes, weaponCopies } from '../../../../../../schema';

function badRequest(message: string) {
  return json({ error: message }, { status: 400 });
}

function isValidAwakeningType(value: unknown): value is (typeof awakeningTypes)[number] {
  return typeof value === 'string' && awakeningTypes.includes(value as (typeof awakeningTypes)[number]);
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
    return badRequest('Invalid weapon ID.');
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
    return badRequest('Invalid weapon ID.');
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return badRequest('Invalid JSON body.');
  }

  const { stars, quantity, awakeningType, awakeningLevel, notes } = body;
  const transcendenceLevel = normalizeTranscendenceLevel(body);

  if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 0 || stars > 5) {
    return badRequest('Invalid stars value (0-5).');
  }

  const db = getDb(env);

  // If quantity is 0 or less, treat as a deletion
  if (typeof quantity === 'number' && quantity <= 0) {
    await db
      .delete(weaponCopies)
      .where(and(eq(weaponCopies.weaponId, weaponId), eq(weaponCopies.stars, stars)));
    return json({ message: 'Copy removed', data: null });
  }

  if (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 1)) {
    return badRequest('Quantity must be a positive integer, or 0 to remove the copy state.');
  }
  if (awakeningType !== undefined && !isValidAwakeningType(awakeningType)) {
    return badRequest('Invalid awakening type.');
  }
  if (awakeningLevel !== undefined && (!Number.isInteger(awakeningLevel) || awakeningLevel < 0 || awakeningLevel > 9)) {
    return badRequest('Awakening level must be between 0 and 9.');
  }
  if (transcendenceLevel === null) {
    return badRequest('Transcendence level must be between 0 and 5.');
  }

  const existingRows = await db
    .select()
    .from(weaponCopies)
    .where(and(eq(weaponCopies.weaponId, weaponId), eq(weaponCopies.stars, stars)))
    .limit(1);
  const existing = existingRows[0];
  const nextAwakeningType = awakeningType ?? existing?.awakeningType ?? 'None';
  const nextAwakeningLevel = nextAwakeningType === 'None' ? 0 : awakeningLevel ?? existing?.awakeningLevel ?? 0;
  const nextTranscendenceLevel = transcendenceLevel ?? existing?.transcendenceLevel ?? 0;
  const nextQuantity = quantity ?? existing?.quantity ?? 1;
  const nextNotes = notes !== undefined ? String(notes) : existing?.notes ?? '';
  const now = Date.now();

  const result = await db
    .insert(weaponCopies)
    .values({
      weaponId,
      stars,
      quantity: nextQuantity,
      awakeningType: nextAwakeningType,
      awakeningLevel: nextAwakeningLevel,
      transcendenceLevel: nextTranscendenceLevel,
      notes: nextNotes,
      updatedAt: now
    })
    .onConflictDoUpdate({
      target: [weaponCopies.weaponId, weaponCopies.stars],
      set: {
        quantity: nextQuantity,
        awakeningType: nextAwakeningType,
        awakeningLevel: nextAwakeningLevel,
        transcendenceLevel: nextTranscendenceLevel,
        notes: nextNotes,
        updatedAt: now
      }
    })
    .returning();

  return json({ data: result[0] });
};
