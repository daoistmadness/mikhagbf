import { expect, test, waitForHydration, type Page } from './fixtures';

const BACKUP_TABLE_NAMES = [
  'weapon_copies', 'summon_copies', 'grids', 'grid_weapons', 'grid_summons', 'teams', 'team_characters',
  'recurring_task_statuses', 'recurring_task_customizations', 'account_profile', 'unite_and_fight',
  'eternals', 'evokers', 'sandbox_zones', 'proud_quests', 'character_ownership'
];

async function loginFixtureUser(page: Page, username = 'demo-user', password = 'spike123') {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await page.locator('input[type="text"]').fill(username);
  await page.locator('input[type="password"]').fill(password);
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
    await loginFixtureUser(page);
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
    await loginFixtureUser(page);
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

test('populated backup round trips and a failed insert rolls back the D1 restore', async ({ page }) => {
  await loginFixtureUser(page);
  const origin = new URL(page.url()).origin;
  async function exportBackup() {
    const response = await page.request.get(`${origin}/api/backup/export`);
    expect(response.status()).toBe(200);
    return response.json() as Promise<ReturnType<typeof validPreviewBackup> & {
      tables: { character_ownership: Record<string, unknown>[] };
    }>;
  }
  async function restore(backup: Awaited<ReturnType<typeof exportBackup>>) {
    return page.request.post(`${origin}/api/backup/import`, {
      data: { confirmation: 'RESTORE FULL DATABASE BACKUP', allow_destructive_restore: true, backup }
    });
  }

  const original = await exportBackup();
  expect(original.tables.character_ownership.length).toBeGreaterThan(0);
  expect((await restore(original)).status()).toBe(200);
  expect((await exportBackup()).tables).toEqual(original.tables);

  const duplicate = structuredClone(original);
  duplicate.tables.character_ownership.push(duplicate.tables.character_ownership[0]);
  const failure = await restore(duplicate);
  expect(failure.status()).toBe(500);
  expect(await failure.json()).toEqual({ success: false, error: 'Database restore failed.' });
  expect((await exportBackup()).tables).toEqual(original.tables);
});


test('a different account cannot restore a populated backup and both snapshots stay unchanged', async ({ page, browser }) => {
  await loginFixtureUser(page);
  const origin = new URL(page.url()).origin;
  const other = await browser.newContext({ baseURL: origin });
  try {
    const requester = await other.newPage();
    await loginFixtureUser(requester, 'e2e-admin', 'e2e-admin-pass');
    async function snapshot(account: Page) {
      const response = await account.request.get(`${origin}/api/backup/export`);
      expect(response.status()).toBe(200);
      return response.json() as Promise<{
        meta: { user_id: string };
        tables: Record<string, unknown[]>;
      }>;
    }

    const original = await snapshot(page);
    const requesterBefore = await snapshot(requester);
    expect(original.meta.user_id).not.toBe(requesterBefore.meta.user_id);
    expect(original.tables.character_ownership.length).toBeGreaterThan(0);

    const response = await requester.request.post(`${origin}/api/backup/import`, {
      data: { confirmation: 'RESTORE FULL DATABASE BACKUP', allow_destructive_restore: true, backup: original }
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ success: false, error: expect.stringContaining('different user') });
    expect((await snapshot(page)).tables).toEqual(original.tables);
    expect((await snapshot(requester)).tables).toEqual(requesterBefore.tables);
  } finally {
    await other.close();
  }
});

test('populated v8 restore preserves distinct copies and grid relationships across repeated imports', async ({ page }) => {
  await loginFixtureUser(page);
  const origin = new URL(page.url()).origin;
  type Row = Record<string, string | number | boolean | null>;
  async function snapshot() {
    const response = await page.request.get(`${origin}/api/backup/export`);
    expect(response.status()).toBe(200);
    return response.json() as Promise<{ meta: { schema_version: number }; tables: Record<string, Row[]> }>;
  }
  async function restore(backup: Awaited<ReturnType<typeof snapshot>>) {
    const response = await page.request.post(`${origin}/api/backup/import`, {
      data: { confirmation: 'RESTORE FULL DATABASE BACKUP', allow_destructive_restore: true, backup }
    });
    expect(response.status()).toBe(200);
  }

  const original = await snapshot();
  try {
    const seed = await page.request.post(`${origin}/api/backup/reset`, {
      data: { action: 'seed', confirmation: 'SEED DUMMY TEST DATA' }
    });
    expect(seed.status()).toBe(200);
    const legacy = await snapshot();
    legacy.meta.schema_version = 8;
    delete legacy.tables.character_ownership;
    for (const row of legacy.tables.weapon_copies) {
      for (const field of ['plus_marks', 'ax_skills', 'skill_level', 'is_favorite']) delete row[field];
    }
    for (const row of legacy.tables.summon_copies) {
      for (const field of ['plus_marks', 'sub_aura_relevance', 'is_favorite']) delete row[field];
    }
    const slot = legacy.tables.grid_weapons.find((row) => row.weapon_copy_id !== null)!;
    const copy = legacy.tables.weapon_copies.find((row) => row.id === slot.weapon_copy_id)!;
    const duplicateId = Math.max(...legacy.tables.weapon_copies.map((row) => Number(row.id))) + 10_000;
    const duplicateStars = (Number(copy.stars) + 1) % 6;
    legacy.tables.weapon_copies.push({ ...copy, id: duplicateId, stars: duplicateStars, notes: 'second synthetic copy' });
    const otherSlot = legacy.tables.grid_weapons.find((row) => row.id !== slot.id)!;
    otherSlot.weapon_id = copy.weapon_id;
    otherSlot.weapon_copy_id = duplicateId;
    otherSlot.stars = duplicateStars;
    otherSlot.transcendence_level = copy.transcendence_level;

    await restore(legacy);
    const normalized = await snapshot();
    expect(normalized.tables.grid_weapons).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: slot.id, weapon_copy_id: copy.id, weapon_id: copy.weapon_id }),
      expect.objectContaining({ id: otherSlot.id, weapon_copy_id: duplicateId, weapon_id: copy.weapon_id })
    ]));
    expect(normalized.tables.weapon_copies).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: duplicateId, stars: duplicateStars, notes: 'second synthetic copy', plus_marks: 0 })
    ]));
    expect(normalized.tables.grid_summons).toEqual(legacy.tables.grid_summons);
    expect(normalized.tables.teams).toEqual(legacy.tables.teams);
    await restore(legacy);
    expect((await snapshot()).tables).toEqual(normalized.tables);
  } finally {
    await restore(original);
  }
});
