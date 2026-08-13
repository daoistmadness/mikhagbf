import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { AppDb } from './auth';
import { getSetupGuideBySlug, listSetupGuides } from './services/setup-guides';

const publicSetupGuideInput = z.object({
  slug: z.string().trim().min(1)
});

export async function loadPublicSetupGuidesForDb(db: AppDb) {
  return listSetupGuides(db, { publishedOnly: true });
}

export async function loadPublicSetupGuideForDb(db: AppDb, slug: string) {
  return getSetupGuideBySlug(db, slug, { publishedOnly: true });
}

async function publicSetupGuideDb(): Promise<AppDb> {
  const [{ getRuntimeEnv }, { getDb }] = await Promise.all([
    import('./runtime'),
    import('../db/client')
  ]);
  const env = getRuntimeEnv();
  if (!env.DB) throw new Error('D1 binding "DB" is not configured.');
  return getDb(env.DB);
}

export const loadPublicSetupGuides = createServerFn({ method: 'GET' }).handler(async () => {
  return loadPublicSetupGuidesForDb(await publicSetupGuideDb());
});

export const loadPublicSetupGuide = createServerFn({ method: 'GET' })
  .validator(publicSetupGuideInput)
  .handler(async ({ data }) => {
    return loadPublicSetupGuideForDb(await publicSetupGuideDb(), data.slug);
  });
