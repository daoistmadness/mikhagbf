import { describe, expect, test } from 'bun:test';
import { buildCanonicalHostRedirect } from '../app/lib/canonical-host';
import { buildRobotsTxt } from '../app/lib/robots';
import { buildSitemapXml } from '../app/routes/sitemap[.]xml';

const canonicalOrigin = 'https://gbfroster.mikuy.my.id';
const workerOrigin = 'https://gbf-account-manager-production.mikhailryu.workers.dev';

describe('SEO indexing policy', () => {
  test('canonical URL construction never trusts workers.dev or incoming local origins', () => {
    const robots = buildRobotsTxt(workerOrigin);
    expect(robots).toContain(`Sitemap: ${canonicalOrigin}/sitemap.xml`);
    expect(robots).not.toContain(workerOrigin);
  });

  test('workers.dev public documents redirect directly to the custom domain', () => {
    const response = buildCanonicalHostRedirect(new Request(`${workerOrigin}/landing?next=%2Fgrids`));
    expect(response?.status).toBe(308);
    expect(response?.headers.get('location')).toBe(`${canonicalOrigin}/?next=%2Fgrids`);
  });

  test('workers.dev operational and private routes remain available', () => {
    expect(buildCanonicalHostRedirect(new Request(`${workerOrigin}/api/health`))).toBeNull();
    expect(buildCanonicalHostRedirect(new Request(`${workerOrigin}/dashboard`))).toBeNull();
    expect(buildCanonicalHostRedirect(new Request(`${workerOrigin}/gbf`, { method: 'POST' }))).toBeNull();
    expect(buildCanonicalHostRedirect(new Request(`${canonicalOrigin}/gbf`))).toBeNull();
  });

  test('robots allows public crawling while disallowing private application routes', () => {
    const robots = buildRobotsTxt();
    expect(robots).toContain('Allow: /');
    expect(robots).toContain('Disallow: /dashboard');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).not.toContain('Disallow: /\n');
    expect(robots).toContain(`Sitemap: ${canonicalOrigin}/sitemap.xml`);
  });

  test('sitemap XML emits canonical locations and only supplied lastmod values', () => {
    const xml = buildSitemapXml([
      { path: '/' },
      { path: '/gbf/roster-planner' },
      { path: '/setups/example', lastmod: '2026-08-14T00:00:00.000Z' }
    ]);
    expect(xml).toContain(`<loc>${canonicalOrigin}/</loc>`);
    expect(xml).toContain(`<loc>${canonicalOrigin}/gbf/roster-planner</loc>`);
    expect(xml).toContain(`<loc>${canonicalOrigin}/setups/example</loc>`);
    expect(xml).toContain('<lastmod>2026-08-14T00:00:00.000Z</lastmod>');
    expect(xml).not.toContain('workers.dev');
  });
});
