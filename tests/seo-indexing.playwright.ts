import { expect, test } from './fixtures';

test.describe('public indexing foundation', () => {
  test('robots.txt points only to the canonical sitemap and protects private paths', async ({ page }) => {
    const response = await page.request.get('/robots.txt');
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toContain('Allow: /');
    expect(body).toContain('Disallow: /dashboard');
    expect(body).toContain('Disallow: /api/');
    expect(body).toContain('Sitemap: https://gbfroster.mikuy.my.id/sitemap.xml');
    expect(body).not.toContain('Disallow: /\n');
    expect(body).not.toContain('workers.dev');
  });

  test('sitemap contains canonical public URLs and excludes legacy/auth/private routes', async ({ page }) => {
    const response = await page.request.get('/sitemap.xml');
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toContain('<loc>https://gbfroster.mikuy.my.id/</loc>');
    expect(body).toContain('<loc>https://gbfroster.mikuy.my.id/gbf</loc>');
    expect(body).toContain('<loc>https://gbfroster.mikuy.my.id/setups</loc>');
    expect(body).toContain('<loc>https://gbfroster.mikuy.my.id/setups/water-nm200-full-auto-2026</loc>');
    expect(body).not.toContain('/landing');
    expect(body).not.toContain('/login');
    expect(body).not.toContain('/welcome');
    expect(body).not.toContain('/dashboard');
    expect(body).not.toContain('/share/');
    expect(body).not.toContain('workers.dev');
    expect(body.match(/<url>/g)?.length).toBeGreaterThanOrEqual(12);
  });

  test('auth and share utilities explicitly opt out of indexing', async ({ page }) => {
    for (const path of ['/login', '/welcome']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    }
  });
});
