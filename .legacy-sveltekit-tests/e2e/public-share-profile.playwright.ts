import { expect, test } from '@playwright/test';
import { createAndAuthenticateAccount } from '../helpers/e2e-auth';

test.describe('Public Share Profile', () => {
	test.beforeEach(async ({ page, request }) => {
		await createAndAuthenticateAccount(request, page.context());
	});

	test('enabled share renders a public profile showcase and raw export JSON remains available', async ({ page }) => {
		const enableResponse = await page.request.post('/api/settings/public-export/enable');
		expect(enableResponse.ok()).toBeTruthy();

		const { slug } = (await enableResponse.json()) as { slug: string };
		expect(slug).toBeTruthy();

		await page.goto(`/share/${slug}`);

		await expect(page).toHaveTitle('Shared GBF Profile');
		await expect(page.locator(`meta[name="description"][content="View this player's Granblue Fantasy roster on Mikhagbf."]`)).toHaveCount(1);
		await expect(page.locator(`meta[property="og:description"][content="View this player's Granblue Fantasy roster on Mikhagbf."]`)).toHaveCount(1);
		await expect(page.locator('meta[name="twitter:card"][content="summary_large_image"]').first()).toHaveCount(1);
		const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
		expect(jsonLd).toContain('"@type":"ProfilePage"');
		await expect(page.getByRole('heading', { name: 'Shared GBF Profile', exact: true })).toBeVisible();
		await expect(page.getByText('Read only', { exact: true })).toBeVisible();
		await expect(page.getByText('Public share enabled', { exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Profile basics', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Roster summary', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Eternals', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Evokers', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Sandbox', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Proud quests', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Need the AI-ready export?', exact: true })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Open public profile' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'View raw export' })).toBeVisible();

		const bodyText = await page.locator('body').innerText();
		expect(bodyText).not.toContain('token_hash');
		expect(bodyText).not.toContain('pin_hash');
		expect(bodyText).not.toContain('token_lookup');
		expect(bodyText).not.toContain('session');
		expect(bodyText).not.toContain('user_id');

		const rawResponse = await page.request.get(`/share/${slug}/json`);
		expect(rawResponse.ok()).toBeTruthy();
		const rawBody = await rawResponse.json();
		expect(rawBody.meta).toBeTruthy();
		expect(rawBody.profile).toBeTruthy();
		expect(rawBody.summary).toBeTruthy();
		expect(rawBody.summary.payload_stats.unowned_characters_excluded).toBe(false);

		// Assert include_unowned_characters=false query parameter parity
		const compactResponse = await page.request.get(`/share/${slug}/json?include_unowned_characters=false`);
		expect(compactResponse.ok()).toBeTruthy();
		const compactBody = await compactResponse.json();
		expect(compactBody.summary.payload_stats.unowned_characters_excluded).toBe(true);

		// All returned characters must be owned when include_unowned_characters=false is passed
		if (Array.isArray(compactBody.characters)) {
			for (const char of compactBody.characters) {
				expect(char.is_owned).toBe(true);
			}
		}
	});

	test('unknown and disabled public shares return 404', async ({ page }) => {
		const enableResponse = await page.request.post('/api/settings/public-export/enable');
		expect(enableResponse.ok()).toBeTruthy();

		const { slug } = (await enableResponse.json()) as { slug: string };
		expect(slug).toBeTruthy();

		const disabledResponse = await page.request.post('/api/settings/public-export/disable');
		expect(disabledResponse.ok()).toBeTruthy();

		const disabledPageResponse = await page.request.get(`/share/${slug}`);
		expect(disabledPageResponse.status()).toBe(404);

		const disabledJsonResponse = await page.request.get(`/share/${slug}/json`);
		expect(disabledJsonResponse.status()).toBe(404);

		const unknownPageResponse = await page.request.get('/share/aaaaaaaaaaaaaaaa');
		expect(unknownPageResponse.status()).toBe(404);
	});
});
