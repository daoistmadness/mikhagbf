import { expect, test } from '@playwright/test';
import { createAndAuthenticateAccount } from '../helpers/e2e-auth';

test.describe('Auth Navigation and Redirects', () => {
	test('authenticated landing behavior shows app/account CTAs', async ({ page, request }) => {
		await createAndAuthenticateAccount(request, page.context());
		
		await page.goto('/landing');
		
		// Header CTAs
		await expect(page.getByRole('link', { name: 'Account', exact: true })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Log in', exact: true })).toBeHidden();
		
		// Hero CTAs
		await expect(page.getByRole('link', { name: 'Open Dashboard' }).first()).toBeVisible();
	});

	test('authenticated users are redirected from /login and /welcome', async ({ page, request }) => {
		await createAndAuthenticateAccount(request, page.context());
		
		await page.goto('/login');
		await expect(page).toHaveURL('/');
		
		await page.goto('/welcome');
		await expect(page).toHaveURL('/');
	});

	test('full logout flow from UI', async ({ page, request }) => {
		await createAndAuthenticateAccount(request, page.context());
		
		await page.goto('/profile');
		await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
		
		const logoutBtn = page.getByRole('button', { name: 'Log out of browser' });
		await expect(logoutBtn).toBeVisible();
		
		await logoutBtn.click();
		
		// Should redirect to login with confirmation
		await expect(page).toHaveURL(/\/login\?logged_out=1/);
		await expect(page.getByText('You have been logged out.')).toBeVisible();
		
		// Profile should no longer be accessible
		await page.goto('/profile');
		await expect(page).toHaveURL(/\/login/);
	});

	test('/advisor redirects authenticated users to /export', async ({ page, request }) => {
		await createAndAuthenticateAccount(request, page.context());

		await page.goto('/advisor');
		await expect(page).toHaveURL(/\/export$/);
	});
});
