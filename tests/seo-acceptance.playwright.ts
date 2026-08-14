import { expect, test } from './fixtures';

const canonicalOrigin = 'https://gbfroster.mikuy.my.id';

test.describe('SEO public search acceptance', () => {
  test('public route matrix is SSR, indexable, and canonical', async ({ page }) => {
    for (const { path, heading } of [
      { path: '/', heading: /private roster planner for granblue fantasy tacticians/i },
      { path: '/gbf', heading: 'Granblue Fantasy Planning Library' },
      { path: '/gbf/roster-planner', heading: 'GBF Roster Planner' },
      { path: '/setups', heading: 'GBF Setup Guides' },
      { path: '/setups/water-nm200-full-auto-2026', heading: 'Water NM200 Full Auto Setup' }
    ]) {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${canonicalOrigin}${path === '/' ? '/' : path}`);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `${canonicalOrigin}${path === '/' ? '/' : path}`);
      expect(await page.locator('html').textContent()).not.toMatch(/recovery token|user_id|auth_session/i);
    }
  });

  test('legacy homepage has exactly one permanent redirect to root', async ({ page }) => {
    const redirect = await page.request.get('/landing', { maxRedirects: 0 });
    expect(redirect.status()).toBe(308);
    expect(redirect.headers().location).toBe('/');

    const response = await page.goto('/landing', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${canonicalOrigin}/`);
  });

  test('robots and sitemap expose only canonical public search URLs', async ({ page }) => {
    const robotsResponse = await page.request.get('/robots.txt');
    expect(robotsResponse.status()).toBe(200);
    const robots = await robotsResponse.text();
    expect(robots).toContain('Allow: /');
    expect(robots).toContain('Disallow: /dashboard');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain(`Sitemap: ${canonicalOrigin}/sitemap.xml`);
    expect(robots).not.toContain('workers.dev');

    const sitemapResponse = await page.request.get('/sitemap.xml');
    expect(sitemapResponse.status()).toBe(200);
    const sitemap = await sitemapResponse.text();
    const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(locations).toContain(`${canonicalOrigin}/`);
    expect(locations).toContain(`${canonicalOrigin}/gbf`);
    expect(locations).toContain(`${canonicalOrigin}/gbf/grid-notes-template`);
    expect(locations).toContain(`${canonicalOrigin}/setups`);
    expect(locations).toContain(`${canonicalOrigin}/setups/water-nm200-full-auto-2026`);
    expect(locations.some((location) => /landing|login|welcome|dashboard|share\//.test(location))).toBe(false);
    expect(locations.every((location) => location.startsWith(canonicalOrigin))).toBe(true);
  });

  test('auth utilities are noindex and private workspace routes stay protected', async ({ page }) => {
    for (const path of ['/login', '/welcome']) {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), path).toBe(200);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${canonicalOrigin}${path}`);
    }

    for (const path of ['/grids', '/roster/weapons', '/roster/summons', '/teams', '/readiness', '/recurring-tasks', '/sync-tool', '/setups/manage']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(page.url()).toMatch(new RegExp(`\\?next=%2F${path.slice(1).replaceAll('/', '%2F')}$`));
      await expect(page.locator('#primary-navigation')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: /your account, in view|weapon roster|team planner|readiness/i })).toHaveCount(0);
    }

    for (const path of ['/api/characters', '/api/weapons', '/api/summons', '/api/grids', '/api/teams', '/api/export/roster']) {
      const response = await page.request.get(path);
      expect(response.status(), path).toBe(401);
    }
  });

  test('public social and structured data stay on the canonical host', async ({ page }) => {
    await page.goto('/gbf', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Granblue Fantasy Planning Library/);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /planning resources/i);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');

    const schemas = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? '{}')));
    const collection = schemas.find((schema) => schema['@type'] === 'CollectionPage');
    expect(collection).toBeTruthy();
    expect(collection.url).toBe(`${canonicalOrigin}/gbf`);
    expect(collection.mainEntity['@type']).toBe('ItemList');
    expect(collection.mainEntity.itemListElement).toHaveLength(9);
    expect(JSON.stringify(collection)).not.toContain('workers.dev');
  });
});
