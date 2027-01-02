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

test.describe('populated historical backups', () => {
for (const version of [7, 8]) {
test(`populated v${version} restore preserves distinct copies and grid relationships across repeated imports`, async ({ page }) => {
  await loginFixtureUser(page);
  const origin = new URL(page.url()).origin;
  type Row = Record<string, string | number | boolean | null>;
  async function snapshot() {
    const response = await page.request.get(`${origin}/api/backup/export`);
    expect(response.status()).toBe(200);
    return response.json() as Promise<{ meta: { schema_version: number; user_id: string }; tables: Record<string, Row[]> }>;
  }
  async function restore(backup: Awaited<ReturnType<typeof snapshot>>) {
    const response = await page.request.post(`${origin}/api/backup/import`, {
      data: { confirmation: 'RESTORE FULL DATABASE BACKUP', allow_destructive_restore: true, backup }
    });
    expect(response.status()).toBe(200);
  }

  async function registry() {
    return Promise.all(['characters', 'weapons', 'summons'].map(async (type) => {
      const response = await page.request.get(`${origin}/api/${type}?full=true`);
      expect(response.status()).toBe(200);
      const { data } = await response.json() as { data: Array<{ id: number; name: string; element: string }> };
      expect(data.length).toBeGreaterThan(0);
      return data;
    }));
  }

  const original = await snapshot();
  const before = await registry();
  const [character, weapon, summon] = before.map((rows) => rows[0]);
  const user_id = original.meta.user_id;
  const base = { user_id, created_at: 1, updated_at: 1 };
  // Reserved synthetic IDs in the disposable test database.
  const id = 900_001;
  const duplicateId = id + 1;
  const duplicateStars = 4;
  const copy = { ...base, id, weapon_id: weapon.id, stars: 3, awakening_type: '', awakening_level: 1, transcendence_level: 0, quantity: 1, notes: '' };
  const slot = { id, grid_id: id, slot_type: 'basic', slot_index: 0, weapon_id: weapon.id, weapon_copy_id: id, stars: 3, transcendence_level: 0, augmentation: null, key_skill_2: null, key_skill_3: null };
  const otherSlot = { ...slot, id: duplicateId, slot_index: 1, weapon_copy_id: duplicateId, stars: duplicateStars };
  const legacy = structuredClone(original);
  legacy.meta.schema_version = version;
  if (version === 7) {
    for (const row of legacy.tables.eternals) {
      row.domain_weapon = row.revenant_weapon;
      row.domain_weapon_flb = row.revenant_weapon_flb;
      delete row.revenant_weapon;
      delete row.revenant_weapon_flb;
    }
    for (const row of legacy.tables.evokers) {
      row.domain_summon = row.sephira_domain;
      row.providence_key_stage = row.nwf_weapon_stage;
      delete row.sephira_domain;
      delete row.nwf_weapon_stage;
    }
  }
  delete legacy.tables.character_ownership;
  legacy.tables.weapon_copies = [copy, { ...copy, id: duplicateId, stars: duplicateStars, notes: 'second synthetic copy' }];
  legacy.tables.summon_copies = [{ ...base, id, summon_id: summon.id, stars: 3, quantity: 1, transcendence_level: 0, notes: '' }];
  legacy.tables.grids = [{ ...base, id, name: 'Legacy restore fixture', element: weapon.element, category: 'FA', highlander_enabled: 0, highlander_reason: '' }];
  legacy.tables.grid_weapons = [slot, otherSlot];
  legacy.tables.grid_summons = [{ id, grid_id: id, slot_type: 'main', slot_index: 0, summon_id: summon.id, summon_copy_id: id, stars: 3, transcendence_level: 0 }];
  legacy.tables.teams = [{ ...base, id, name: 'Legacy restore team', element: character.element, type: 'FA', mc_class: '', mc_skills: '[]', mc_notes: '', mainhand_note: '', grid_id: id, notes: '' }];
  legacy.tables.team_characters = [{ team_id: id, character_id: character.id, slot_index: 0, is_essential: 0, slot_role: 'Standard' }];

  try {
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
    expect((await snapshot()).tables).toEqual(original.tables);
    expect(await registry()).toEqual(before);
  }
});
}
});

test('dummy seeding requires an administrator and leaves the account untouched on denial', async ({ page }) => {
  await loginFixtureUser(page);
  const origin = new URL(page.url()).origin;
  const before = await page.request.get(`${origin}/api/backup/export`);
  expect(before.ok()).toBe(true);
  const baseline = (await before.json()).tables;
  const response = await page.request.post(`${origin}/api/backup/reset`, {
    data: { action: 'seed', confirmation: 'SEED DUMMY TEST DATA' }
  });
  expect(response.status()).toBe(403);
  const after = await page.request.get(`${origin}/api/backup/export`);
  expect(after.ok()).toBe(true);
  expect((await after.json()).tables).toEqual(baseline);
});
