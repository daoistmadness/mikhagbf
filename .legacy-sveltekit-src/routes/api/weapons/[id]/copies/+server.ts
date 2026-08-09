import { and, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { awakeningTypes, weaponCopies } from '../../../../../../schema';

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

export const GET: RequestHandler = async ({ params, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const id = parseInt(params.id ?? '');
  if (isNaN(id)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid weapon ID.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  const copies = await db
    .select()
    .from(weaponCopies)
    .where(and(eq(weaponCopies.userId, userId), eq(weaponCopies.weaponId, id)))
    .orderBy(weaponCopies.stars);

  return json({ data: copies });
};

export const POST: RequestHandler = async ({ params, request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const weaponId = parseInt(params.id ?? '');
  if (isNaN(weaponId)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid weapon ID.');
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid JSON body.');
  }

  const { stars, quantity, awakeningType, awakeningLevel, notes, plusMarks, axSkills, skillLevel, isFavorite } = body;
  const transcendenceLevel = normalizeTranscendenceLevel(body);

  if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 0 || stars > 5) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid stars value (0-5).');
  }

  const db = getDb(env);
  const userId = locals.user!.id;

  // If quantity is 0 or less, treat as a deletion
  if (typeof quantity === 'number' && quantity <= 0) {
    await db
      .delete(weaponCopies)
      .where(and(eq(weaponCopies.userId, userId), eq(weaponCopies.weaponId, weaponId), eq(weaponCopies.stars, stars)));
    return json({ message: 'Copy removed', data: null });
  }

  if (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 1)) {
    return apiError(400, 'VALIDATION_ERROR', 'Quantity must be a positive integer, or 0 to remove the copy state.');
  }
  if (awakeningType !== undefined && !isValidAwakeningType(awakeningType)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid awakening type.');
  }
  if (awakeningLevel !== undefined && (!Number.isInteger(awakeningLevel) || awakeningLevel < 0 || awakeningLevel > 9)) {
    return apiError(400, 'VALIDATION_ERROR', 'Awakening level must be between 0 and 9.');
  }
  if (transcendenceLevel === null) {
    return apiError(400, 'VALIDATION_ERROR', 'Transcendence level must be between 0 and 5.');
  }
  if (plusMarks !== undefined && (!Number.isInteger(plusMarks) || plusMarks < 0)) {
    return apiError(400, 'VALIDATION_ERROR', 'Plus marks must be a non-negative integer.');
  }
  if (skillLevel !== undefined && (!Number.isInteger(skillLevel) || skillLevel < 1)) {
    return apiError(400, 'VALIDATION_ERROR', 'Skill level must be a positive integer.');
  }

  const existingRows = await db
    .select()
    .from(weaponCopies)
    .where(and(eq(weaponCopies.userId, userId), eq(weaponCopies.weaponId, weaponId), eq(weaponCopies.stars, stars)))
    .limit(1);
  const existing = existingRows[0];
  const nextAwakeningType = awakeningType ?? existing?.awakeningType ?? 'None';
  const nextAwakeningLevel = nextAwakeningType === 'None' ? 0 : awakeningLevel ?? existing?.awakeningLevel ?? 0;
  const nextTranscendenceLevel = transcendenceLevel ?? existing?.transcendenceLevel ?? 0;
  const nextQuantity = quantity ?? existing?.quantity ?? 1;
  const nextNotes = notes !== undefined ? String(notes) : existing?.notes ?? '';
  const nextPlusMarks = plusMarks !== undefined ? Number(plusMarks) : existing?.plusMarks ?? 0;
  const nextAxSkills = axSkills !== undefined ? String(axSkills) : existing?.axSkills ?? '';
  const nextSkillLevel = skillLevel !== undefined ? Number(skillLevel) : existing?.skillLevel ?? 1;
  const nextIsFavorite = isFavorite !== undefined ? Boolean(isFavorite) : existing?.isFavorite ?? false;
  const now = Date.now();

  const result = await db
    .insert(weaponCopies)
    .values({
      userId,
      weaponId,
      stars,
      quantity: nextQuantity,
      awakeningType: nextAwakeningType,
      awakeningLevel: nextAwakeningLevel,
      transcendenceLevel: nextTranscendenceLevel,
      notes: nextNotes,
      plusMarks: nextPlusMarks,
      axSkills: nextAxSkills,
      skillLevel: nextSkillLevel,
      isFavorite: nextIsFavorite,
      updatedAt: now
    })
    .onConflictDoUpdate({
      target: [weaponCopies.userId, weaponCopies.weaponId, weaponCopies.stars],
      set: {
        quantity: nextQuantity,
        awakeningType: nextAwakeningType,
        awakeningLevel: nextAwakeningLevel,
        transcendenceLevel: nextTranscendenceLevel,
        notes: nextNotes,
        plusMarks: nextPlusMarks,
        axSkills: nextAxSkills,
        skillLevel: nextSkillLevel,
        isFavorite: nextIsFavorite,
        updatedAt: now
      }
    })
    .returning();

  return json({ data: result[0] });
};
