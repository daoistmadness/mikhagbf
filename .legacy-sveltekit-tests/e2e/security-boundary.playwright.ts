import { expect, test } from '@playwright/test';
import { createAndAuthenticateAccount } from '../helpers/e2e-auth';

test.describe('Security Boundaries', () => {
	test('GET /logout returns 405 or redirects to login', async ({ request }) => {
		const response = await request.get('/logout', { maxRedirects: 0 });
		// If logged out, it redirects to login (302)
		// If logged in, it should return 405 because only POST is defined
		expect([302, 405]).toContain(response.status());
	});

	test('unauthenticated users are redirected from private pages', async ({ page }) => {
		await page.context().clearCookies();
		
		const privatePages = [
			'/',
			'/account',
			'/profile',
			'/backup',
			'/export',
			'/grids',
			'/teams',
			'/readiness',
			'/recurring-tasks',
			'/roster/weapons',
			'/setup',
			'/sync-tool'
		];
		
		for (const path of privatePages) {
			await page.goto(path);
			// Redirects to /landing or /login
			expect(page.url()).toMatch(/\/(landing|login)/);
		}
	});

	test('sitemap and robots are publicly accessible', async ({ page }) => {
		await page.context().clearCookies();

		const sitemapResponse = await page.goto('/sitemap.xml');
		expect(sitemapResponse?.status()).toBe(200);
		await expect(page).not.toHaveURL(/\/login/);
		await expect(page.locator('body')).toContainText('<urlset');

		const robotsResponse = await page.goto('/robots.txt');
		expect(robotsResponse?.status()).toBe(200);
		await expect(page).not.toHaveURL(/\/login/);
		await expect(page.locator('body')).toContainText('User-agent: *');
	});

	test('public pages send baseline security headers', async ({ page }) => {
		await page.context().clearCookies();

		const response = await page.goto('/landing');
		expect(response?.status()).toBe(200);

		const headers = response?.headers() ?? {};
		expect(headers['content-security-policy']).toContain("default-src 'self'");
		expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
		expect(headers['strict-transport-security']).toContain('max-age=31536000');
		expect(headers['x-frame-options']).toBe('DENY');
		expect(headers['x-content-type-options']).toBe('nosniff');
		expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
		expect(headers['cross-origin-opener-policy']).toBe('same-origin');
		expect(headers['cross-origin-resource-policy']).toBe('same-origin');
		expect(headers['permissions-policy']).toContain('camera=()');
		expect(headers['permissions-policy']).toContain('microphone=()');
		expect(headers['permissions-policy']).toContain('geolocation=()');
	});

	test('unauthenticated users get 401 from private APIs', async ({ request }) => {
		const privateApis = ['/api/profile', '/api/grids', '/api/teams', '/api/backup/status'];
		
		for (const path of privateApis) {
			const response = await request.get(path);
			expect(response.status()).toBe(401);
			const body = await response.json();
			expect(body.code).toBe('UNAUTHORIZED');
		}
	});

	test('authenticated users cannot delete registry items', async ({ page, request }) => {
		await createAndAuthenticateAccount(request, page.context());
		
		const registryApis = ['/api/characters', '/api/weapons', '/api/summons'];
		
		for (const path of registryApis) {
			// Use page.request to include context cookies
			const response = await page.request.delete(path, {
				data: { id: 1 }
			});
			expect(response.status()).toBe(403);
			const body = await response.json();
			expect(body.code).toBe('FORBIDDEN');
		}
	});

	test('disabled public share returns 404', async ({ page, request }) => {
		// Create account
		await createAndAuthenticateAccount(request, page.context());
		
		// Enable export to get slug
		const enableRes = await page.request.post('/api/settings/public-export/enable');
		const { slug } = await enableRes.json();
		
		// Disable it
		await page.request.post('/api/settings/public-export/disable');
		
		// Visiting slug should return 404
		const profileResponse = await page.request.get(`/share/${slug}`);
		expect(profileResponse.status()).toBe(404);

		const rawResponse = await page.request.get(`/share/${slug}/json`);
		expect(rawResponse.status()).toBe(404);
	});
});
