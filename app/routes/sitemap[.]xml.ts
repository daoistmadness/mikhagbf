import { createFileRoute } from '@tanstack/react-router';
import { gbfPages } from '../lib/content/gbf-pages';
import { CANONICAL_SITE_ORIGIN, buildCanonicalUrl } from '../lib/site';

export type SitemapEntry = {
  path: string;
  lastmod?: string;
};

function escapeXml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function trustedLastmod(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function buildSitemapXml(entries: SitemapEntry[]) {
  const urls = entries.map(({ path, lastmod }) => {
    const lastmodTag = lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : '';
    return `  <url><loc>${escapeXml(buildCanonicalUrl(path, CANONICAL_SITE_ORIGIN))}</loc>${lastmodTag}</url>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

async function loadIndexableEntries() {
  const [{ getRuntimeEnv }, { getDb }] = await Promise.all([
    import('../lib/runtime'),
    import('../db/client')
  ]);
  const env = getRuntimeEnv();
  if (!env.DB) throw new Error('D1 binding "DB" is not configured.');

  const { listSetupGuides } = await import('../lib/services/setup-guides');
  const setupGuides = await listSetupGuides(getDb(env.DB), { publishedOnly: true });
  const entries: SitemapEntry[] = [
    { path: '/' },
    { path: '/gbf' },
    ...Object.values(gbfPages)
      .filter((page) => page.indexable !== false)
      .map((page) => ({ path: `/gbf/${page.slug}` })),
    { path: '/setups' },
    ...setupGuides.map((guide) => ({
      path: `/setups/${guide.slug}`,
      lastmod: trustedLastmod(guide.updatedAt)
    }))
  ];

  return entries;
}

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => new Response(buildSitemapXml(await loadIndexableEntries()), {
        headers: {
          'cache-control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
          'content-type': 'application/xml; charset=utf-8'
        }
      })
    }
  }
});
