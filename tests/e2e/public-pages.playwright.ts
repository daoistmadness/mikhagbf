import { expect, test } from '@playwright/test';

test.describe('Public Pages', () => {
	test('/landing loads publicly and shows public CTAs', async ({ page }) => {
		await page.context().clearCookies();
		await page.goto('/landing');
		
		await expect(page.getByRole('link', { name: 'Log in', exact: true })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Get Started', exact: true })).toBeVisible();
		
		// Hero CTAs
		await expect(page.getByRole('link', { name: 'Create Free Account' }).first()).toBeVisible();
		await expect(page.getByRole('link', { name: 'I already have a token' }).first()).toBeVisible();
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
});
