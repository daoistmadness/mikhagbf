import { expect, test } from './fixtures';

const canonicalOrigin = 'https://gbfroster.mikuy.my.id';

test.describe('public metadata foundation', () => {
  for (const { path, canonical } of [
    { path: '/', canonical: '/' },
    { path: '/gbf', canonical: '/gbf' },
    { path: '/gbf/weapon-grid-planner', canonical: '/gbf/weapon-grid-planner' },
    { path: '/setups', canonical: '/setups' },
    { path: '/setups/water-nm200-full-auto-2026', canonical: '/setups/water-nm200-full-auto-2026' }
  ]) {
    test(`${path} emits complete canonical social metadata`, async ({ page }) => {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), path).toBe(200);
      await expect(page).toHaveTitle(/.+/);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${canonicalOrigin}${canonical}`);
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /.+/);
      await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /.+/);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `${canonicalOrigin}${canonical}`);
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', `${canonicalOrigin}/og-image.png`);
    });
  }

  for (const path of ['/login', '/welcome']) {
    test(`${path} is complete but noindex`, async ({ page }) => {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), path).toBe(200);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `${canonicalOrigin}${path}`);
      await expect(page.locator('meta[property="og:url"]')).not.toHaveAttribute('content', /workers\.dev/);
    });
  }

  test('public JSON-LD describes only the visible public hierarchy', async ({ page }) => {
    const schemas = async () => page.locator('script[type="application/ld+json"]').evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? '{}')));

    const homeResponse = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(homeResponse?.status()).toBe(200);
    const homeSchemas = await schemas();
    expect(homeSchemas).toHaveLength(1);
    expect(homeSchemas[0]['@type']).toBe('WebSite');
    expect(homeSchemas[0].url).toBe(`${canonicalOrigin}/`);

    const libraryResponse = await page.goto('/gbf', { waitUntil: 'domcontentloaded' });
    expect(libraryResponse?.status()).toBe(200);
    const librarySchemas = await schemas();
    const library = librarySchemas.find((schema) => schema['@type'] === 'CollectionPage');
    expect(library).toBeTruthy();
    expect(library.mainEntity['@type']).toBe('ItemList');
    expect(library.mainEntity.numberOfItems).toBe(9);
    expect(library.mainEntity.itemListElement).toHaveLength(9);
    expect(JSON.stringify(library)).not.toContain('workers.dev');

    const setupsResponse = await page.goto('/setups', { waitUntil: 'domcontentloaded' });
    expect(setupsResponse?.status()).toBe(200);
    const setupSchemas = await schemas();
    const setupCollection = setupSchemas.find((schema) => schema['@type'] === 'CollectionPage');
    expect(setupCollection.mainEntity.numberOfItems).toBe(1);
    expect(setupCollection.mainEntity.itemListElement[0].item).toBe(`${canonicalOrigin}/setups/water-nm200-full-auto-2026`);

    const guideResponse = await page.goto('/gbf/weapon-grid-planner', { waitUntil: 'domcontentloaded' });
    expect(guideResponse?.status()).toBe(200);
    const guideBreadcrumb = (await schemas()).find((schema) => schema['@type'] === 'BreadcrumbList');
    expect(guideBreadcrumb.itemListElement.map((item: { name: string }) => item.name)).toEqual(['Home', 'Planning Library', 'GBF Weapon Grid Planner']);

    const setupResponse = await page.goto('/setups/water-nm200-full-auto-2026', { waitUntil: 'domcontentloaded' });
    expect(setupResponse?.status()).toBe(200);
    const setupBreadcrumb = (await schemas()).find((schema) => schema['@type'] === 'BreadcrumbList');
    expect(setupBreadcrumb.itemListElement.map((item: { name: string }) => item.name)).toEqual(['Home', 'Setup Guides', 'Water NM200 Full Auto Setup']);
    expect(JSON.stringify(setupBreadcrumb)).not.toMatch(/user_id|recovery|token/i);
  });
});
