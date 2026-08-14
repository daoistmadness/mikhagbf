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
});
