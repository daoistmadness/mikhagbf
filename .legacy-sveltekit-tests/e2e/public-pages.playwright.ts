import { expect, test } from '@playwright/test';
import { listPublishedSetupGuides } from '../../src/lib/content/setup-guides';
import { gbfPages } from '../../src/lib/pseo/gbf-pages';

const publicSitemapPaths = [
	'/landing',
	'/login',
	'/welcome',
	'/gbf',
	...Object.keys(gbfPages).map((slug) => `/gbf/${slug}`),
	'/setups',
	...listPublishedSetupGuides().map((guide) => `/setups/${guide.slug}`)
];

const excludedSitemapPaths = [
	'/',
	'/account',
	'/api/health',
	'/api/export/roster',
	'/backup',
	'/export',
	'/grids',
	'/profile',
	'/readiness',
	'/recurring-tasks',
	'/roster/weapons',
	'/setup',
	'/setups/draft-dark-revans-manual-notes',
	'/share/example-slug',
	'/share/example-slug/json',
	'/sync-tool',
	'/teams'
] as const;

function sitemapPaths(body: string) {
	return [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
}

test.describe('Public Pages', () => {
	test('/landing loads publicly and shows public CTAs', async ({ page }) => {
		await page.context().clearCookies();
		await page.goto('/landing');
		
		await expect(page.getByRole('link', { name: 'Log in', exact: true })).toBeVisible();
		
		// Hero CTAs
		await expect(page.getByRole('link', { name: 'Create Free Account' }).first()).toBeVisible();
	});

	test('/gbf loads publicly and shows the library hub', async ({ page }) => {
		await page.context().clearCookies();
		await page.goto('/gbf');

		await expect(page).toHaveURL(/\/gbf$/);
		await expect(page.getByRole('heading', { name: 'Granblue Fantasy Planning Library', exact: true })).toBeVisible();
		for (const slug of Object.keys(gbfPages)) {
			await expect(page.locator(`a[href="/gbf/${slug}"]`).first()).toBeVisible();
		}
	});

	test('/login loads publicly and shows the login form', async ({ page }) => {
		await page.context().clearCookies();
		await page.goto('/login');
		
		await expect(page.getByRole('heading', { name: 'Log in', exact: true })).toBeVisible();
		await expect(page.locator('#login-token')).toBeVisible();
		await expect(page.locator('#login-pin')).toBeVisible();
	});

	test('/welcome loads publicly and shows registration flow', async ({ page }) => {
		await page.context().clearCookies();
		await page.goto('/welcome');
		
		await expect(page.getByRole('heading', { name: 'Create account', exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Create new account' })).toBeVisible();
	});

	test('/welcome exposes public SEO metadata', async ({ page }) => {
		await page.context().clearCookies();
		await page.goto('/welcome');

		await expect(page).toHaveTitle('Create Account | Mikhagbf');
		await expect(page.locator('meta[property="og:title"][content="Create Account | Mikhagbf"]')).toHaveCount(1);
		await expect(page.locator('meta[name="twitter:card"][content="summary_large_image"]').first()).toHaveCount(1);
		const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
		expect(jsonLd).toContain('"@type":"WebApplication"');
	});

	test('/gbf/weapon-grid-planner loads publicly and shows the guide', async ({ page }) => {
		await page.context().clearCookies();
		await page.goto('/gbf/weapon-grid-planner');

		await expect(page).toHaveURL(/\/gbf\/weapon-grid-planner$/);
		await expect(page.getByRole('heading', { name: 'Granblue Fantasy Weapon Grid Planner', exact: true })).toBeVisible();
	});

	test('/gbf/invalid-slug returns 404', async ({ request }) => {
		const response = await request.get('/gbf/invalid-slug', { maxRedirects: 0 });
		expect(response.status()).toBe(404);
	});

	test('/setups loads publicly and lists published setup guides only', async ({ page }) => {
		await page.context().clearCookies();
		await page.goto('/setups');

		await expect(page).toHaveURL(/\/setups$/);
		await expect(page.getByRole('heading', { name: 'GBF Setup Guides', exact: true })).toBeVisible();
		await expect(page.locator('a[href="/setups/water-nm200-full-auto-2026"]').first()).toBeVisible();
		await expect(page.getByText('Draft Dark Revans Manual Notes')).toHaveCount(0);
	});

	test('/setups/[slug] loads publicly and unpublished setup guide returns 404', async ({ page, request }) => {
		await page.context().clearCookies();
		await page.goto('/setups/water-nm200-full-auto-2026');

		await expect(page).toHaveURL(/\/setups\/water-nm200-full-auto-2026$/);
		await expect(page).toHaveTitle('Water NM200 Full Auto Setup | GBF Setup Guide');
		await expect(page.getByRole('heading', { name: 'Water NM200 Full Auto Setup', exact: true })).toBeVisible();
		await expect(page.getByText('This public payload is manually authored and contains no private roster data.')).toBeVisible();

		const draftResponse = await request.get('/setups/draft-dark-revans-manual-notes', { maxRedirects: 0 });
		expect(draftResponse.status()).toBe(404);
	});

	test('/sitemap.xml loads publicly and returns sitemap XML', async ({ request }) => {
		const response = await request.get('/sitemap.xml', { maxRedirects: 0 });
		expect(response.status()).toBe(200);
		expect(response.headers()['content-type']).toContain('xml');

		const body = await response.text();
		expect(body).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
		const paths = sitemapPaths(body);

		for (const path of publicSitemapPaths) {
			expect(paths).toContain(path);
		}
		for (const path of excludedSitemapPaths) {
			expect(paths).not.toContain(path);
		}
		expect(body).not.toContain('Login | Mikhagbf Roster Manager');
	});

	test('/robots.txt loads publicly and returns robots rules', async ({ request }) => {
		const response = await request.get('/robots.txt', { maxRedirects: 0 });
		expect(response.status()).toBe(200);
		expect(response.headers()['content-type']).toContain('text/plain');

		const body = await response.text();
		expect(body).toContain('User-agent: *');
		expect(body).toContain('Sitemap:');
		expect(body).toContain('Allow: /setups');
		expect(body).toContain('Allow: /share/');
		expect(body).not.toContain('Login | Mikhagbf Roster Manager');
	});
});
