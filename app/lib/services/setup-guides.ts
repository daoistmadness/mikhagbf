import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { setupGuides } from '../../db/schema';
import { setupGuides as staticSetupGuides } from '../content/setup-guides';
import { z } from 'zod';

const guideTagsSchema = z.array(z.string());
const guideSectionsSchema = z.array(z.object({ title: z.string(), body: z.string() }));

export class SetupGuideServiceError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

function parseJsonSafely<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function formatGuide(row: typeof setupGuides.$inferSelect) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    element: row.element,
    contentType: row.contentType,
    difficulty: row.difficulty,
    teamType: row.teamType,
    tags: parseJsonSafely<string[]>(row.tags, []),
    published: row.published,
    publishedAt: row.publishedAt,
    sections: parseJsonSafely<Array<{ title: string; body: string }>>(row.sections, []),
    setup: parseJsonSafely<any>(row.setupPayload, null),
    relatedGbfSlugs: parseJsonSafely<string[]>(row.relatedGbfSlugs, []),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

export async function seedDefaultSetupGuides(db: AppDb) {
  const existing = await db.select({ count: sql<number>`count(*)` }).from(setupGuides);
  if (Number(existing[0]?.count ?? 0) > 0) return;

  const now = Date.now();
  const values = Object.values(staticSetupGuides).map((guide) => ({
    slug: guide.slug,
    title: guide.title,
    summary: guide.summary,
    element: guide.element as any,
    contentType: guide.contentType,
    difficulty: guide.difficulty,
    teamType: guide.teamType,
    tags: JSON.stringify(guide.tags),
    published: guide.published,
    publishedAt: guide.publishedAt,
    sections: JSON.stringify(guide.sections),
    setupPayload: guide.setup ? JSON.stringify(guide.setup) : null,
    relatedGbfSlugs: JSON.stringify((guide as any).relatedGbfSlugs ?? []),
    createdAt: now,
    updatedAt: now
  }));

  if (values.length > 0) {
    // Concurrent first reads can both observe an empty table. Ignore the
    // conflicting default slugs so seeding stays idempotent under a race.
    await db.insert(setupGuides).values(values).onConflictDoNothing();
  }
}

export async function listSetupGuides(db: AppDb, options?: { publishedOnly?: boolean }) {
  await seedDefaultSetupGuides(db);

  const rows = options?.publishedOnly
    ? await db.select().from(setupGuides).where(eq(setupGuides.published, true)).orderBy(desc(setupGuides.updatedAt), asc(setupGuides.title))
    : await db.select().from(setupGuides).orderBy(desc(setupGuides.updatedAt), asc(setupGuides.title));

  return rows.map(formatGuide);
}

export async function getSetupGuideBySlug(db: AppDb, slug: string, options?: { publishedOnly?: boolean }) {
  await seedDefaultSetupGuides(db);

  const filters = [eq(setupGuides.slug, slug)];
  if (options?.publishedOnly) {
    filters.push(eq(setupGuides.published, true));
  }

  const rows = await db.select().from(setupGuides).where(and(...filters)).limit(1);
  if (!rows[0]) return null;

  return formatGuide(rows[0]);
}

export async function upsertSetupGuide(db: AppDb, body: any) {
  await seedDefaultSetupGuides(db);

  const now = Date.now();
  const slug = String(body.slug || '').trim().toLowerCase();
  const title = String(body.title || '').trim();
  const element = String(body.element || 'Any').trim();

  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    throw new SetupGuideServiceError(400, '"slug" is required and must contain lower-case letters, numbers, and hyphens only.');
  }

  if (!title) {
    throw new SetupGuideServiceError(400, '"title" is required.');
  }

  const id = body.id ? Number(body.id) : undefined;
  if (id) {
    const existing = await db.select().from(setupGuides).where(eq(setupGuides.id, id)).get();
    if (!existing) {
      throw new SetupGuideServiceError(404, 'Setup guide not found.');
    }
  } else {
    const duplicate = await db.select().from(setupGuides).where(eq(setupGuides.slug, slug)).get();
    if (duplicate) {
      throw new SetupGuideServiceError(400, `A setup guide with slug "${slug}" already exists.`, 'DUPLICATE_SLUG');
    }
  }

  const tagsInput = body.tags;
  const tags = typeof tagsInput === 'string'
    ? { success: true as const, data: tagsInput.split(',').map((tag: string) => tag.trim()).filter(Boolean) }
    : tagsInput === undefined ? { success: true as const, data: [] } : guideTagsSchema.safeParse(tagsInput);
  if (!tags.success) {
    throw new SetupGuideServiceError(400, '"tags" must be a string or an array of strings.');
  }

  const sectionsInput = body.sections;
  const sections = sectionsInput === undefined
    ? { success: true as const, data: [] }
    : guideSectionsSchema.safeParse(sectionsInput);
  if (!sections.success) {
    throw new SetupGuideServiceError(400, '"sections" must be an array of objects with string titles and bodies.');
  }
  const setupPayload = body.setup ? (typeof body.setup === 'string' ? body.setup : JSON.stringify(body.setup)) : null;
  const published = Boolean(body.published);
  const publishedAt = published ? (body.publishedAt || new Date().toISOString().split('T')[0]) : null;

  const values = {
    slug,
    title,
    summary: String(body.summary || '').trim(),
    element: element as any,
    contentType: String(body.contentType || 'General').trim(),
    difficulty: String(body.difficulty || 'Normal').trim(),
    teamType: String(body.teamType || 'FA').trim(),
    tags: JSON.stringify(tags.data),
    published,
    publishedAt,
    sections: JSON.stringify(sections.data),
    setupPayload,
    relatedGbfSlugs: JSON.stringify(Array.isArray(body.relatedGbfSlugs) ? body.relatedGbfSlugs : []),
    updatedAt: now
  };

  if (id) {
    const [updated] = await db.update(setupGuides).set(values).where(eq(setupGuides.id, id)).returning();
    return formatGuide(updated);
  }

  const [inserted] = await db.insert(setupGuides).values({ ...values, createdAt: now }).returning();
  return formatGuide(inserted);
}

export async function deleteSetupGuide(db: AppDb, id: number) {
  const [deleted] = await db.delete(setupGuides).where(eq(setupGuides.id, id)).returning();
  if (!deleted) {
    throw new SetupGuideServiceError(404, 'Setup guide not found.');
  }
  return { id: deleted.id, message: 'Setup guide deleted' };
}
