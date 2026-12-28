import '@tanstack/react-start/server-only';
import type { AppDb } from './auth';
import { getSetupGuideBySlug, listSetupGuides } from './services/setup-guides';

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

export async function loadPublicSetupGuides() {
  return loadPublicSetupGuidesForDb(await publicSetupGuideDb());
}

export async function loadPublicSetupGuide(slug: string) {
  return loadPublicSetupGuideForDb(await publicSetupGuideDb(), slug);
}
