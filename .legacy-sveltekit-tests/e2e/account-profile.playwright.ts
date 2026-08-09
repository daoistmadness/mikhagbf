import { expect, test } from '@playwright/test';
import { createAndAuthenticateAccount } from '../helpers/e2e-auth';

test.describe('Account HQ Profile', () => {
	test.beforeEach(async ({ page, request }) => {
		await createAndAuthenticateAccount(request, page.context());
	});

	test('Account HQ profile renders all key sections', async ({ page }) => {
		await page.goto('/profile');
		
		await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
		await expect(page.getByText('Token + PIN Security Notice')).toBeVisible();
		
		// Core sections in 2x2 grid
		await expect(page.getByRole('heading', { name: 'Player Profile', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Session', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Share Roster', exact: true })).toBeVisible();
		await expect(page.getByText('Create a read-only public profile that shows your roster counts, progression, and selected setup summaries. Raw AI export access remains available separately.', { exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Data Management', exact: true })).toBeVisible();
		
		// Progression section
		await expect(page.getByRole('heading', { name: 'Progression Data', exact: true })).toBeVisible();
		await expect(page.getByText('Eternals Progression')).toBeVisible();
		await expect(page.getByText('Evokers Progression')).toBeVisible();
		
		// Roster Snapshot at bottom
		await expect(page.getByRole('heading', { name: 'Roster Snapshot', exact: true })).toBeVisible();
	});

	test('Player Profile form supports auto-save', async ({ page }) => {
		await page.goto('/profile');

		await expect(page).toHaveURL(/\/profile$/);
		await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
		await page.waitForLoadState('networkidle');

		const rankInput = page.getByLabel('Rank');
		await expect(rankInput).toBeVisible();

		const currentRank = await rankInput.inputValue();
		const nextRank = currentRank === '121' ? '122' : '121';

		const saveResponse = page.waitForResponse((response) =>
			response.url().includes('/api/profile') &&
			response.request().method() === 'PUT'
		);

		const masterLevelInput = page.getByLabel('Master Level');
		await rankInput.fill(nextRank);
		const [response] = await Promise.all([
			saveResponse,
			masterLevelInput.click()
		]);
		expect(response.ok()).toBeTruthy();

		// Verify persistence on reload
		await page.reload();
		await expect(page.getByLabel('Rank')).toHaveValue(nextRank);
	});

	test('Share Roster link management', async ({ page }) => {
		await page.goto('/profile');
		
		// Initially disabled
		await expect(page.getByText('Disabled').first()).toBeVisible();
		await expect(page.getByText('Disabled links still keep their slug, but only enabled links resolve publicly.', { exact: true })).toBeVisible();
		
		const enableBtn = page.getByRole('button', { name: 'Enable public profile' });
		await enableBtn.click();
		await expect(page.getByText('Public profile enabled.')).toBeVisible();

		const urlInput = page.getByLabel('Public profile URL');
		await expect(urlInput).toBeVisible();
		const originalUrl = await urlInput.inputValue();
		await expect(page.getByRole('link', { name: 'Open public profile' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Copy public profile link' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'View raw export' })).toBeVisible();
		
		// Regenerate
		page.on('dialog', dialog => dialog.accept());
		await page.getByRole('button', { name: 'Regenerate link' }).click();
		await expect(page.getByText('Public profile link regenerated.')).toBeVisible();
		await expect(urlInput).not.toHaveValue(originalUrl);
		
		// Disable
		await page.getByRole('button', { name: 'Disable sharing' }).click();
		await expect(page.getByText('Public profile disabled.')).toBeVisible();
		await expect(urlInput).toBeHidden();
	});
});
