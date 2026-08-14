import { expect, test, type Page } from './fixtures';

const BACKUP_TABLE_NAMES = [
  'weapon_copies', 'summon_copies', 'grids', 'grid_weapons', 'grid_summons', 'teams', 'team_characters',
  'recurring_task_statuses', 'recurring_task_customizations', 'account_profile', 'unite_and_fight',
  'eternals', 'evokers', 'sandbox_zones', 'proud_quests', 'character_ownership'
];

async function loginAsDemoUser(page: Page) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill('demo-user');
  await page.locator('input[type="password"]').fill('spike123');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test$/);
  const sessionId = (await page.context().cookies()).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: new URL(page.url()).origin }]);
}

function validPreviewBackup() {
  return {
    meta: {
      backup_type: 'mikhagbf_user_backup',
      schema_version: 9,
      user_id: 'backup-preview-user',
      generated_at: '2026-08-14T00:00:00.000Z',
      source: 'cloudflare-d1',
      table_order: BACKUP_TABLE_NAMES
    },
    tables: Object.fromEntries(BACKUP_TABLE_NAMES.map((name) => [name, []]))
  };
}

test.describe('backup operational feedback', () => {
  test('previews schema and row counts but keeps server ownership errors as failures', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.route('**/api/backup/import', async (route) => {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: 'Backup belongs to a different user and cannot be imported into this account.' })
      });
    });
    await page.goto('/backup', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Backup JSON file').setInputFiles({
      name: 'schema-v9-preview.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(validPreviewBackup()))
    });

    await expect(page.getByRole('region', { name: 'Restore preview' })).toContainText('Schema v9 · 0 rows');
    await expect(page.getByText('Server revalidates', { exact: true })).toBeVisible();
    await page.getByLabel('Restore confirmation').fill('RESTORE FULL DATABASE BACKUP');
    const restoreButton = page.getByRole('button', { name: 'Execute Destructive Restore' });
    await expect(restoreButton).toBeEnabled();
    await restoreButton.click();

    await expect(page.getByRole('alert')).toContainText('Backup belongs to a different user');
    await expect(page.getByRole('status')).not.toContainText('Database restored successfully');
  });

  test('malformed restore files and backup generation failures remain visible errors', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.route('**/api/backup/export', async (route) => {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'backup service unavailable' }) });
    });
    await page.goto('/backup', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Backup JSON file').setInputFiles({
      name: 'malformed.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{ malformed')
    });
    await expect(page.getByRole('alert')).toContainText('not valid JSON');
    await expect(page.getByRole('button', { name: 'Execute Destructive Restore' })).toBeDisabled();

    await page.getByRole('button', { name: /Download Backup JSON/i }).click();
    await expect(page.getByRole('alert')).toContainText('HTTP 503');
    await expect(page.getByRole('status')).not.toContainText('Backup downloaded successfully');
  });
});
