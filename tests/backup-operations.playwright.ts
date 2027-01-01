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
      tables: Record<string, unknown[]>;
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

test('backup restore preserves copy identity and rejects mismatched weapon and summon registry items', async ({ page }) => {
  await loginFixtureUser(page);
  const origin = new URL(page.url()).origin;
  async function exportBackup() {
    const response = await page.request.get(`${origin}/api/backup/export`);
    expect(response.status()).toBe(200);
    return response.json() as Promise<{ tables: Record<string, unknown[]> }>;
  }
  const restore = (backup: { tables: Record<string, unknown[]> }) => page.request.post(`${origin}/api/backup/import`, {
    data: { confirmation: 'RESTORE FULL DATABASE BACKUP', allow_destructive_restore: true, backup }
  });
  const original = await exportBackup();

  try {
    const registryResponse = await page.request.get(`${origin}/api/weapons?full=true`);
    expect(registryResponse.status()).toBe(200);
    const registry = (await registryResponse.json() as { data: Array<{ id: number; element: string }> }).data;
    const [weapon, differentWeapon] = registry;
    if (!weapon || !differentWeapon || weapon.id === differentWeapon.id) throw new Error('E2E weapon registry fixture requires two distinct rows.');

    const copyResponse = await page.request.post(`${origin}/api/weapons/${weapon.id}/copies`, { data: { stars: 5, quantity: 1, transcendence_level: 0 } });
    expect(copyResponse.status()).toBe(200);
    const copy = (await copyResponse.json() as { data: { id: number } }).data;
    const gridResponse = await page.request.post(`${origin}/api/grids`, { data: { name: 'Backup Copy Identity Fixture', element: weapon.element } });
    expect(gridResponse.status()).toBe(201);
    const grid = (await gridResponse.json() as { data: { id: number } }).data;
    const slotResponse = await page.request.post(`${origin}/api/grids/${weapon.element}`, {
      data: { gridId: grid.id, slotType: 'basic', slotIndex: 0, weaponId: weapon.id, weaponCopyId: copy.id, stars: 5, transcendenceLevel: 0 }
    });
    expect(slotResponse.status()).toBe(200);

    const summonRegistryResponse = await page.request.get(`${origin}/api/summons?full=true`);
    expect(summonRegistryResponse.status()).toBe(200);
    const summonRegistry = (await summonRegistryResponse.json() as { data: Array<{ id: number }> }).data;
    const [summon, differentSummon] = summonRegistry;
    if (!summon || !differentSummon || summon.id === differentSummon.id) throw new Error('E2E summon registry fixture requires two distinct rows.');
    const summonCopyResponse = await page.request.post(`${origin}/api/summons/${summon.id}/copies`, { data: { stars: 5, quantity: 1, transcendence_level: 0 } });
    expect(summonCopyResponse.status()).toBe(200);
    const summonCopy = (await summonCopyResponse.json() as { data: { id: number } }).data;
    const summonSlotResponse = await page.request.post(`${origin}/api/grids/${weapon.element}`, {
      data: { gridId: grid.id, slotType: 'main', slotIndex: 0, summonId: summon.id, summonCopyId: summonCopy.id, stars: 5, transcendenceLevel: 0 }
    });
    expect(summonSlotResponse.status()).toBe(200);

    // Copy upgrades do not rewrite existing grid slots; restore must round-trip this exported state.
    expect((await page.request.post(`${origin}/api/weapons/${weapon.id}/copies`, {
      data: { stars: 5, quantity: 1, transcendence_level: 1 }
    })).status()).toBe(200);
    expect((await page.request.post(`${origin}/api/summons/${summon.id}/copies`, {
      data: { stars: 5, quantity: 1, transcendence_level: 1 }
    })).status()).toBe(200);

    const populated = await exportBackup();
    expect((await restore(populated)).status()).toBe(200);
    expect((await exportBackup()).tables).toEqual(populated.tables);

    const weaponStarsMismatch = structuredClone(populated);
    const weaponStarTarget = (weaponStarsMismatch.tables.grid_weapons as Array<Record<string, unknown>>)
      .find((row) => row.grid_id === grid.id && row.weapon_copy_id === copy.id);
    if (!weaponStarTarget) throw new Error('E2E backup omitted the created weapon slot.');
    weaponStarTarget.stars = 4;
    expect((await restore(weaponStarsMismatch)).status()).toBe(400);
    expect((await exportBackup()).tables).toEqual(populated.tables);

    const summonStarsMismatch = structuredClone(populated);
    const summonStarTarget = (summonStarsMismatch.tables.grid_summons as Array<Record<string, unknown>>)
      .find((row) => row.grid_id === grid.id && row.summon_copy_id === summonCopy.id);
    if (!summonStarTarget) throw new Error('E2E backup omitted the created summon slot.');
    summonStarTarget.stars = 4;
    expect((await restore(summonStarsMismatch)).status()).toBe(400);
    expect((await exportBackup()).tables).toEqual(populated.tables);

    const weaponMismatch = structuredClone(populated);
    const weaponSlots = weaponMismatch.tables.grid_weapons as Array<Record<string, unknown>>;
    const weaponTarget = weaponSlots.find((row) => row.grid_id === grid.id && row.weapon_copy_id === copy.id);
    if (!weaponTarget) throw new Error('E2E backup omitted the created weapon slot.');
    weaponTarget.weapon_id = differentWeapon.id;

    expect((await restore(weaponMismatch)).status()).toBe(400);
    expect((await exportBackup()).tables).toEqual(populated.tables);

    const summonMismatch = structuredClone(populated);
    const summonSlots = summonMismatch.tables.grid_summons as Array<Record<string, unknown>>;
    const summonTarget = summonSlots.find((row) => row.grid_id === grid.id && row.summon_copy_id === summonCopy.id);
    if (!summonTarget) throw new Error('E2E backup omitted the created summon slot.');
    summonTarget.summon_id = differentSummon.id;

    expect((await restore(summonMismatch)).status()).toBe(400);
    expect((await exportBackup()).tables).toEqual(populated.tables);
  } finally {
    const cleanup = await restore(original);
    expect(cleanup.status()).toBe(200);
    expect((await exportBackup()).tables).toEqual(original.tables);
  }
});

test('validates backup column types and preserves valid legacy boolean values', async ({ page }) => {
  await loginFixtureUser(page);
  const origin = new URL(page.url()).origin;
  const exportBackup = async () => {
    const response = await page.request.get(`${origin}/api/backup/export`);
    expect(response.status()).toBe(200);
    return response.json() as Promise<{ tables: Record<string, unknown[]>; [key: string]: unknown }>;
  };
  const restore = (backup: { tables: Record<string, unknown[]>; [key: string]: unknown }) => page.request.post(`${origin}/api/backup/import`, {
    data: { confirmation: 'RESTORE FULL DATABASE BACKUP', allow_destructive_restore: true, backup }
  });
  const before = await exportBackup();

  try {
    const gridResponse = await page.request.post(`${origin}/api/grids`, { data: { name: `Backup types ${Date.now()}`, element: 'Wind' } });
    expect(gridResponse.status()).toBe(201);
    const grid = (await gridResponse.json() as { data: { id: number } }).data;
    const teamResponse = await page.request.post(`${origin}/api/teams`, {
      data: { name: `Backup types ${Date.now()}`, element: 'Wind', type: 'FA', grid_id: grid.id, mc_skills: ['Wind skill'] }
    });
    expect(teamResponse.status()).toBe(201);
    const team = (await teamResponse.json() as { data: { id: number } }).data;
    const registryResponse = await page.request.get(`${origin}/api/weapons?full=true`);
    expect(registryResponse.status()).toBe(200);
    const [weapon] = (await registryResponse.json() as { data: Array<{ id: number }> }).data;
    if (!weapon) throw new Error('E2E backup type fixture requires a weapon registry row.');
    const copyResponse = await page.request.post(`${origin}/api/weapons/${weapon.id}/copies`, {
      data: { stars: 5, awakening_type: '', quantity: 1 }
    });
    expect(copyResponse.status()).toBe(200);
    const original = await exportBackup();
    const teamRow = (original.tables.teams as Array<Record<string, unknown>>).find((row) => row.id === team.id);
    const ownershipRow = (original.tables.character_ownership as Array<Record<string, unknown>>)[0];
    if (!teamRow || !ownershipRow) throw new Error('E2E backup type fixture requires team and ownership rows.');

    async function expectRejectedWithoutMutation(malformed: typeof original) {
      const response = await restore(malformed);
      expect(response.status()).toBe(400);
      expect((await exportBackup()).tables).toEqual(original.tables);
    }

    const invalidInteger = structuredClone(original);
    (invalidInteger.tables.character_ownership as Array<Record<string, unknown>>)
      .find((row) => row.id === ownershipRow.id)!.level = 'not-an-integer';
    await expectRejectedWithoutMutation(invalidInteger);

    const invalidJson = structuredClone(original);
    (invalidJson.tables.teams as Array<Record<string, unknown>>).find((row) => row.id === team.id)!.mc_skills = '{';
    await expectRejectedWithoutMutation(invalidJson);

    const wrongJsonShape = structuredClone(original);
    (wrongJsonShape.tables.teams as Array<Record<string, unknown>>).find((row) => row.id === team.id)!.mc_skills = '{"unexpected":true}';
    await expectRejectedWithoutMutation(wrongJsonShape);

    const invalidEnum = structuredClone(original);
    (invalidEnum.tables.teams as Array<Record<string, unknown>>).find((row) => row.id === team.id)!.element = 'Mars';
    await expectRejectedWithoutMutation(invalidEnum);

    const persistedCopyValue = structuredClone(original);
    const weaponCopy = (persistedCopyValue.tables.weapon_copies as Array<Record<string, unknown>>)[0];
    if (!weaponCopy) throw new Error('E2E backup type fixture requires a weapon copy row.');
    weaponCopy.awakening_type = '';
    expect((await restore(persistedCopyValue)).status()).toBe(200);
    const normalizedWeaponCopy = (await exportBackup()).tables.weapon_copies as Array<Record<string, unknown>>;
    expect(normalizedWeaponCopy.find((row) => row.id === weaponCopy.id)?.awakening_type).toBe('');

    const legacyBoolean = structuredClone(original);
    const legacyOwnershipRow = (legacyBoolean.tables.character_ownership as Array<Record<string, unknown>>)[0];
    if (!legacyOwnershipRow) throw new Error('E2E backup type fixture requires character ownership data.');
    legacyOwnershipRow.is_owned = true;
    expect((await restore(legacyBoolean)).status()).toBe(200);
    const normalizedBoolean = (await exportBackup()).tables.character_ownership as Array<Record<string, unknown>>;
    expect(normalizedBoolean.find((row) => row.id === legacyOwnershipRow.id)?.is_owned).toBe(1);
  } finally {
    const cleanup = await restore(before);
    expect(cleanup.status()).toBe(200);
    expect((await exportBackup()).tables).toEqual(before.tables);
  }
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
});

test('backup import and reset reject JSON null without changing account data', async ({ page }) => {
  await loginFixtureUser(page);
  const origin = new URL(page.url()).origin;
  const before = await page.request.get(`${origin}/api/backup/export`);
  expect(before.status()).toBe(200);
  const snapshot = await before.json();
  const jsonNull = { data: 'null', headers: { 'content-type': 'application/json' } };

  const importResponse = await page.request.post(`${origin}/api/backup/import`, jsonNull);
  expect(importResponse.status()).toBe(400);
  expect(await importResponse.json()).toMatchObject({ success: false, error: 'Request body must be a JSON object.' });

  const resetResponse = await page.request.post(`${origin}/api/backup/reset`, jsonNull);
  expect(resetResponse.status()).toBe(400);
  expect(await resetResponse.json()).toMatchObject({ error: 'Request body must be a JSON object.' });

  const after = await page.request.get(`${origin}/api/backup/export`);
  expect(after.status()).toBe(200);
  expect((await after.json()).tables).toEqual(snapshot.tables);
});
