import { expect, test, type Page } from './fixtures';
import { absoluteE2EUrl } from './e2e-url';

type Copy = {
  id: number;
  stars: number;
  quantity: number;
  transcendenceLevel: number;
  notes: string;
  plusMarks: number;
  isFavorite: boolean;
  skillLevel?: number;
  axSkills?: string;
  subAuraRelevance?: boolean;
};

type InventoryRow = {
  id: number;
  name: string;
  series: string;
  copies: Copy[];
};

type Surface = {
  kind: 'weapon' | 'summon';
  path: '/roster/weapons' | '/roster/summons';
  api: '/api/weapons?full=true' | '/api/summons?full=true';
  copyApi: (id: number) => string;
  searchLabel: 'Search weapons' | 'Search summons';
  seriesLabel: 'Filter weapons by series' | 'Filter summons by series';
  ownedLabel: 'Owned copies only';
};

const surfaces: Surface[] = [
  { kind: 'weapon', path: '/roster/weapons', api: '/api/weapons?full=true', copyApi: (id) => `/api/weapons/${id}/copies`, searchLabel: 'Search weapons', seriesLabel: 'Filter weapons by series', ownedLabel: 'Owned copies only' },
  { kind: 'summon', path: '/roster/summons', api: '/api/summons?full=true', copyApi: (id) => `/api/summons/${id}/copies`, searchLabel: 'Search summons', seriesLabel: 'Filter summons by series', ownedLabel: 'Owned copies only' }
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

async function chooseFixture(page: Page, surface: Surface) {
  const response = await page.request.get(absoluteE2EUrl(surface.api, page));
  expect(response.status()).toBe(200);
  const body = await response.json() as { data: InventoryRow[] };
  expect(body.data.length).toBeGreaterThan(0);

  for (const row of body.data) {
    const availableStars = [5, 4, 3, 2, 1, 0].find((stars) => !row.copies.some((copy) => copy.stars === stars));
    if (availableStars !== undefined) return { row, stars: availableStars, previous: null };
  }

  const row = body.data[0]!;
  const previous = row.copies.find((copy) => copy.stars === 5) ?? row.copies[0]!;
  return { row, stars: previous.stars, previous };
}

function copyPayload(surface: Surface, stars: number, quantity: number, copy?: Copy) {
  const payload = {
    stars,
    quantity,
    transcendence_level: copy?.transcendenceLevel ?? 0,
    notes: copy?.notes ?? '',
    plus_marks: copy?.plusMarks ?? 0,
    is_favorite: copy?.isFavorite ?? false
  } as Record<string, unknown>;
  if (surface.kind === 'weapon') {
    payload.skill_level = copy?.skillLevel ?? 1;
    payload.ax_skills = copy?.axSkills ?? '';
  } else {
    payload.sub_aura_relevance = copy?.subAuraRelevance ?? false;
  }
  return payload;
}

async function restoreFixture(page: Page, surface: Surface, fixture: { row: InventoryRow; stars: number; previous: Copy | null }) {
  const response = await page.request.post(absoluteE2EUrl(surface.copyApi(fixture.row.id), page), {
    data: fixture.previous ? copyPayload(surface, fixture.previous.stars, fixture.previous.quantity, fixture.previous) : { stars: fixture.stars, quantity: 0 }
  });
  expect(response.status(), `${surface.kind} fixture cleanup`).toBe(200);
}

async function exerciseSurface(page: Page, surface: Surface) {
  const fixture = await chooseFixture(page, surface);
  const createdPayload = copyPayload(surface, fixture.stars, 1);
  const seedResponse = await page.request.post(absoluteE2EUrl(surface.copyApi(fixture.row.id), page), { data: createdPayload });
  expect(seedResponse.status(), `${surface.kind} fixture seed`).toBe(200);
  const seededCopy = (await seedResponse.json() as { data: Copy }).data;

  try {
    await page.goto(surface.path, { waitUntil: 'domcontentloaded' });
    await expect(page.getByLabel(surface.searchLabel)).toBeVisible();
    await expect(page.getByLabel(surface.seriesLabel)).toBeVisible();
    await expect(page.getByRole('checkbox', { name: surface.ownedLabel })).toBeVisible();

    const seriesFilter = page.getByLabel(surface.seriesLabel);
    await seriesFilter.selectOption({ index: 1 });
    await seriesFilter.selectOption('All');

    await page.getByRole('checkbox', { name: surface.ownedLabel }).check();
    await page.getByLabel(surface.searchLabel).fill(fixture.row.name);
    const row = page.locator('tbody tr').filter({ hasText: fixture.row.name });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Edit' }).click();
    const fieldPrefix = `${surface.kind}-copy-${seededCopy.id}-desktop`;
    const editor = page.locator(`[data-copy-editor="${fieldPrefix}"]:visible`);
    await expect(editor).toBeVisible();

    const quantity = editor.locator(`#${fieldPrefix}-quantity`);
    await quantity.scrollIntoViewIfNeeded({ timeout: 5_000 });
    await expect(quantity).toBeEditable({ timeout: 5_000 });
    await quantity.fill('0', { timeout: 5_000 });
    await expect(editor.getByText(/Quantity must be at least 1/i)).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Save copy state' })).toBeDisabled();

    await quantity.fill('2', { timeout: 5_000 });
    await editor.locator(`#${fieldPrefix}-notes`).fill(`Phase 1 ${surface.kind} editor check`, { timeout: 5_000 });
    if (surface.kind === 'weapon') {
      await editor.locator(`#${fieldPrefix}-skill-level`).fill('10', { timeout: 5_000 });
    } else {
      await editor.getByRole('checkbox', { name: 'Sub-aura relevant' }).check();
    }
    const saveButton = editor.getByRole('button', { name: 'Save copy state' });
    await expect(saveButton).toBeEnabled();
    const saveResponse = page.waitForResponse((candidate) => candidate.url().includes(surface.copyApi(fixture.row.id)) && candidate.request().method() === 'POST', { timeout: 15_000 });
    await saveButton.click();
    expect((await saveResponse).status()).toBe(200);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('checkbox', { name: surface.ownedLabel }).check();
    await page.getByLabel(surface.searchLabel).fill(fixture.row.name);
    const reloadedRow = page.locator('tbody tr').filter({ hasText: fixture.row.name });
    await expect(reloadedRow).toBeVisible();
    await reloadedRow.getByRole('button', { name: 'Edit' }).click();
    const reloadedEditor = page.locator(`[data-copy-editor="${fieldPrefix}"]:visible`);
    await expect(reloadedEditor.locator(`#${fieldPrefix}-quantity`)).toHaveValue('2');
    await expect(reloadedEditor.locator(`#${fieldPrefix}-notes`)).toHaveValue(`Phase 1 ${surface.kind} editor check`);
    if (surface.kind === 'weapon') {
      await expect(reloadedEditor.locator(`#${fieldPrefix}-skill-level`)).toHaveValue('10');
    } else {
      await expect(reloadedEditor.getByRole('checkbox', { name: 'Sub-aura relevant' })).toBeChecked();
    }
  } finally {
    await restoreFixture(page, surface, fixture);
  }
}

test.describe('weapon and summon inventory modernization', () => {
  test('filters, owned-only rows, validated editing, and reload persistence work for both inventory types', async ({ page }) => {
    test.setTimeout(90_000);
    await loginAsDemoUser(page);
    for (const surface of surfaces) await exerciseSurface(page, surface);
  });

  test('responsive inventory surfaces remain within the viewport', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.setViewportSize({ width: 375, height: 812 });
    for (const surface of surfaces) {
      await page.goto(surface.path, { waitUntil: 'domcontentloaded' });
      const dimensions = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
      expect(dimensions.scrollWidth, `${surface.kind} mobile overflow`).toBeLessThanOrEqual(dimensions.clientWidth + 1);
    }
  });
});
