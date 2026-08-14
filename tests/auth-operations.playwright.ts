import { expect, test } from './fixtures';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test.describe('authentication UX failure recovery', () => {
  test('login service failures remain visible and retryable', async ({ page }) => {
    await page.route('**/api/auth/login', async (route) => {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'login service unavailable' })
      });
    });

    await page.goto('/login');
    await page.getByLabel('Recovery Token (20 digits)').fill('12345678901234567890');
    await page.getByLabel('PIN (4-8 digits)').fill('2468');
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(page.getByRole('alert')).toContainText('Unable to sign in right now');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Log in' })).toBeEnabled();
  });

  test('PIN setup retries without creating a second pending account', async ({ page }) => {
    let registrationCalls = 0;
    let pinCalls = 0;

    await page.route('**/api/auth/register', async (route) => {
      registrationCalls += 1;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ token: '12345678901234567890' })
      });
    });
    await page.route('**/api/auth/set-pin', async (route) => {
      pinCalls += 1;
      if (pinCalls === 1) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'PIN service unavailable' })
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'PIN set.' })
      });
    });

    await page.goto('/welcome');
    await page.getByLabel('Create PIN Code (4-8 digits)').fill('2468');
    await page.getByLabel('Confirm PIN Code').fill('2468');
    await page.getByRole('button', { name: 'Initialize Account' }).click();

    await expect(page.getByRole('alert')).toContainText('PIN service unavailable');
    await expect(page.getByRole('button', { name: 'Retry PIN setup' })).toBeVisible();
    expect(registrationCalls).toBe(1);
    expect(pinCalls).toBe(1);

    await page.getByRole('button', { name: 'Retry PIN setup' }).click();
    await expect(page.getByLabel('Recovery Token', { exact: true })).toHaveText('12345678901234567890');
    expect(registrationCalls).toBe(1);
    expect(pinCalls).toBe(2);
  });
});
