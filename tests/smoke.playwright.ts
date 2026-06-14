import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { E2E_PIN, cookiePair, createAndAuthenticateAccount, createE2EAccount } from './helpers/e2e-auth';

let e2eToken: string | null = null;

const PRIMARY_ROUTES = [
	{
		path: '/',
		heading: /^GBF roster manager$/i,
		stableText: 'Account setup'
	},
	{
		path: '/grids',
		heading: /^Grids$/i,
		stableText: 'Create Grid'
	},
	{
		path: '/teams',
		heading: /^Teams$/i,
		stableText: 'New Team'
	},
	{
		path: '/readiness',
		heading: /Readiness Dashboard/i,
		stableText: 'AI Export Readiness'
	},
	{
		path: '/recurring-tasks',
		heading: /Recurring Tasks/i,
		stableText: 'Remaining High Priority'
	},
	{
		path: '/sync-tool',
		heading: /Sync Tool/i,
		stableText: 'Run Audit'
	},
	{
		path: '/advisor',
		heading: /Structured roster export/i,
		stableText: 'Generate export'
	},
	{
		path: '/export',
		heading: /Structured roster export/i,
		stableText: 'Generate export'
	},
	{
		path: '/backup',
		heading: /^Database Backup$/i,
		stableText: 'Restore Full Database Backup'
	},
	{
		path: '/profile',
		heading: /^Account$/i,
		stableText: 'Player Profile'
	}
] as const;

async function visitAndAssert(page: Page, path: string, heading: RegExp, stableText: string) {
	await page.goto(path, { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: heading })).toBeVisible();
	await expect(page.getByText(stableText, { exact: true }).first()).toBeVisible();
}

async function expectStableControl(page: Page, control: string) {
	const exactLabel = page.getByLabel(control, { exact: true });
	if (await exactLabel.count()) {
		await expect(exactLabel.first()).toBeVisible();
		return;
	}

	await expect(page.getByText(control, { exact: true }).first()).toBeVisible();
}

async function apiJson<T>(page: Page, path: string, init?: Parameters<Page['request']['fetch']>[1]): Promise<T> {
	const response = await page.request.fetch(path, init);
	expect(response.ok()).toBeTruthy();
	return (await response.json()) as T;
}

async function createFireGrid(page: Page, name: string) {
	const body = await apiJson<{ data: { id: number; name: string } }>(page, '/api/grids', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		data: { element: 'Fire', name, category: 'QA' } as any
	});
	return body.data;
}

function escapeRegex(value: string) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function deleteFireGrid(page: Page, id: number) {
	const response = await page.request.fetch('/api/grids/Fire', {
		method: 'DELETE',
		headers: { 'Content-Type': 'application/json' },
		data: { id }
	});
	if (!response.ok() && response.status() !== 404) {
		console.warn(`Failed to clean up Fire grid ${id}: ${response.status()} ${await response.text()}`);
	}
}

async function deleteTeam(page: Page, id: number) {
	const response = await page.request.fetch('/api/teams', {
		method: 'DELETE',
		headers: { 'Content-Type': 'application/json' },
		data: { id }
	});
	if (!response.ok() && response.status() !== 404) {
		console.warn(`Failed to clean up team ${id}: ${response.status()} ${await response.text()}`);
	}
}

async function firstOwned<T>(page: Page, path: string): Promise<T | null> {
	const body = await apiJson<{ data: T[] }>(page, path);
	return body.data[0] ?? null;
}

async function chooseFirstSearchableOption(page: Page, label: string, search?: string) {
	await page.getByRole('button', { name: label }).click();
	const listbox = page.getByRole('listbox');
	await expect(listbox).toBeVisible();
	if (search) {
		await page.getByLabel(`${label} search`).fill(search);
		await expect(listbox.getByRole('option', { name: new RegExp(escapeRegex(search), 'i') }).first()).toBeVisible();
	} else {
		await expect(listbox.getByRole('option').first()).toBeVisible();
	}
	await page.keyboard.press('Enter');
	await expect(listbox).toBeHidden();
}

test.beforeAll(async ({ request }) => {
	const registerResponse = await request.post('/api/auth/register');
	expect(registerResponse.ok()).toBeTruthy();
	const registered = (await registerResponse.json()) as { token: string };
	e2eToken = registered.token;
	const pendingCookie = cookiePair(registerResponse, 'pending_auth_user');

	const pinResponse = await request.post('/api/auth/set-pin', {
		headers: { cookie: pendingCookie },
		data: { pin: E2E_PIN }
	});
	expect(pinResponse.ok()).toBeTruthy();
	const authCookie = cookiePair(pinResponse, 'auth_session');

	const seedResponse = await request.post('/api/backup/reset', {
		headers: { cookie: authCookie },
		data: {
			action: 'seed',
			confirmation: 'SEED DUMMY TEST DATA'
		}
	});
	expect(seedResponse.ok()).toBeTruthy();
});

test.beforeEach(async ({ page }) => {
	if (!e2eToken) throw new Error('E2E account token was not initialized.');

	const loginResponse = await page.request.post('/api/auth/login', {
		data: {
			token: e2eToken,
			pin: E2E_PIN
		}
	});
	expect(loginResponse.ok()).toBeTruthy();
	const authCookie = cookiePair(loginResponse, 'auth_session');
	const [, value] = authCookie.split('=');
	await page.context().addCookies([
		{
			name: 'auth_session',
			value,
			domain: '127.0.0.1',
			path: '/',
			httpOnly: true,
			sameSite: 'Strict'
		}
	]);
});

test('app shell loads with stable navigation', async ({ page }) => {
	await page.goto('/', { waitUntil: 'domcontentloaded' });

	await expect(page).toHaveTitle(/GBF Roster Manager|Dashboard/i);
	await expect(page.getByRole('heading', { name: /^GBF roster manager$/i })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Setup', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Sync', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Characters', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Grids', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Teams', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Readiness', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Export', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Backup', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Profile', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Prompt Builder', exact: true })).toHaveCount(0);
});

test('onboarding destinations explain the next step for a fresh account', async ({ page, request }) => {
	await createAndAuthenticateAccount(request, page.context());

	await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: 'Start by syncing the GBF Wiki registry' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Go to Dashboard' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Browse Characters' })).toBeVisible();

	await page.goto('/roster/characters', { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: /^Characters$/i })).toBeVisible();
	await expect(page.getByText('No owned characters marked yet', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open Sync Tool' })).toBeVisible();

	await page.goto('/roster/weapons', { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: /^Weapons$/i })).toBeVisible();
	await expect(page.getByText('No weapon copies tracked yet', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open Sync Tool' })).toBeVisible();

	await page.goto('/roster/summons', { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: /^Summons$/i })).toBeVisible();
	await expect(page.getByText('No summon copies tracked yet', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open Sync Tool' })).toBeVisible();

	await page.goto('/grids', { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: /^Grids$/i })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'No grids built yet.' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Add weapons' })).toBeVisible();

	await page.goto('/teams', { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: /^Teams$/i })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'No teams created yet.' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open Grids' })).toBeVisible();

	await page.goto('/export', { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: /Structured roster export/i })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Export readiness' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open Backup Tools' })).toBeVisible();
	await expect(page.getByText('Owned-only export:', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open public profile' })).toBeVisible();
	await expect(page.getByText('Your export is not ready yet', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open Sync Tool' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Go to Dashboard' })).toBeVisible();
});

test('export controls generate feedback and download the roster JSON', async ({ page, request }) => {
	await createAndAuthenticateAccount(request, page.context());

	await page.goto('/export', { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('button', { name: 'Download JSON' })).toBeDisabled();

	await page.getByRole('button', { name: 'Generate export' }).click();
	await expect(page.getByText('Export JSON generated. Download is ready below.', { exact: true })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Prompt readiness' })).toBeVisible();
	await expect(
		page.getByText(
			'Key roster data for this prompt type is missing. Fix the items below before generating if you want the strongest answer.',
			{ exact: true }
		)
	).toBeVisible();
	await expect(
		page.getByText(
			'All character levels are zero, so the export cannot prove investment or readiness.',
			{ exact: true }
		)
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open Sync' })).toBeVisible();

	const downloadPromise = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download JSON' }).click();
	const download = await downloadPromise;

	expect(download.suggestedFilename()).toBe('gbf_roster.json');
	await expect(page.locator('#json-preview-textarea')).toBeVisible();
	await expect(page.getByText('Copy JSON', { exact: true })).toBeVisible({ timeout: 10000 });

	await expect(page.getByRole('button', { name: 'Download prompt' })).toBeDisabled();
	await page.getByRole('button', { name: 'Generate prompt' }).click();
	await expect(page.getByText('Prompt generated. Download is ready below.', { exact: true })).toBeVisible();
	await expect(page.getByText('Generated prompt size:', { exact: false })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Copy prompt' })).toBeEnabled();
	await page.getByRole('button', { name: 'Fast names only' }).click();
	await expect(page.getByRole('button', { name: 'Fast names only' })).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByText('Prompt options changed. Generate again before copying or downloading the latest prompt.', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Generate prompt' }).click();
	await expect(page.getByText('Prompt generated. Download is ready below.', { exact: true })).toBeVisible();

	const promptDownloadPromise = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download prompt' }).click();
	const promptDownload = await promptDownloadPromise;

	expect(promptDownload.suggestedFilename()).toBe('gbf_roster_prompt.md');
	const promptDownloadPath = await promptDownload.path();
	expect(promptDownloadPath).toBeTruthy();
	const generatedPrompt = await page.getByLabel('Generated prompt preview').inputValue();
	expect(generatedPrompt).toContain('This is a fast names-only payload. Do not judge investment, readiness, uncap state, copy availability, or exact grid strength from this payload.');
	if (promptDownloadPath) {
		const downloadedPrompt = await readFile(promptDownloadPath, 'utf8');
		expect(downloadedPrompt).toBe(generatedPrompt);
	}
});

test('dashboard onboarding checklist renders for authenticated users', async ({ page }) => {
	await page.goto('/', { waitUntil: 'domcontentloaded' });

	await expect(page.getByRole('heading', { name: 'Account setup' })).toBeVisible();
	await expect(
		page.getByText('Follow these steps to turn a fresh account into a useful GBF planning workspace.', { exact: true })
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'Go to Sync Tool' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Export roster' })).toBeVisible();
});

test('primary routes render stable headings and controls', async ({ page }) => {
	for (const route of PRIMARY_ROUTES) {
		await visitAndAssert(page, route.path, route.heading, route.stableText);
	}
});

test('DaisyUI theme shell renders without crashing', async ({ page }) => {
	await page.goto('/', { waitUntil: 'domcontentloaded' });

	await expect(page.locator('html')).toBeAttached();
	await expect(page.locator('body')).toBeAttached();
	await expect(page.locator('main')).toBeVisible();
	await expect(page.getByRole('heading', { name: /^GBF roster manager$/i })).toBeVisible();
});

test('SearchableSelect opens on the teams page', async ({ page }) => {
	await page.goto('/teams', { waitUntil: 'domcontentloaded' });

	await expect(page.getByRole('heading', { name: /^Teams$/i })).toBeVisible();
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'New Team' }).click();

	const gridSelect = page.getByRole('button', { name: 'Linked grid' });
	await expect(gridSelect).toBeVisible();
	await gridSelect.click();

	await expect(page.getByRole('listbox')).toBeVisible();
	await expect(page.getByLabel('Linked grid search')).toBeVisible();
});

test('Fire grid builder supports create, edit, slot assignment, Highlander toggle, and linked delete protection', async ({ page }) => {
	const weapon = await firstOwned<{ id: number }>(page, '/api/weapons?owned=true');
	const summon = await firstOwned<{ id: number }>(page, '/api/summons?owned=true');
	const character = await firstOwned<{ id: number }>(page, '/api/characters?owned=true&limit=1');
	test.skip(!weapon || !summon || !character, 'Fire grid/team smoke test requires at least one owned weapon, summon, and character.');

	const stamp = Date.now();
	const grid = await createFireGrid(page, `Fire QA Grid ${stamp}`);
	let teamId: number | null = null;

	try {
		await page.goto(`/grids/Fire?grid_id=${grid.id}`, { waitUntil: 'domcontentloaded' });
		await expect(page.getByRole('heading', { name: /Fire Grids/i })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Weapon Summary' })).toBeVisible();

		await page.getByRole('textbox', { name: 'Grid name' }).fill(`Fire QA Grid Edited ${stamp}`);
		await page.getByRole('textbox', { name: 'Grid category' }).fill('FA QA');
		await page.getByRole('button', { name: 'Save grid name and category' }).click();
		await expect(page.getByText('Grid details saved.')).toBeVisible();

		await page.getByRole('button', { name: /Jump to B1 weapon slot/i }).click();
		await chooseFirstSearchableOption(page, 'Basic weapon slot 1');
		await expect(page.getByText('Weapon slot saved.')).toBeVisible();

		await chooseFirstSearchableOption(page, 'Main summon');
		await expect(page.getByText('Summon slot saved.')).toBeVisible();

		await page.getByLabel('Enable Highlander checking for this grid').check();
		await expect(page.getByLabel('Highlander activation reason')).toBeVisible();
		await page.getByLabel('Highlander activation reason').fill('QA explicit Highlander check');
		await page.getByRole('button', { name: 'Save grid name and category' }).click();
		await expect(page.getByText('Grid details saved.')).toBeVisible();

		const teamBody = await apiJson<{ data: { id: number } }>(page, '/api/teams', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			data: {
				name: `Fire Linked Delete QA ${stamp}`,
				element: 'Fire',
				type: 'FA',
				mc_class: 'Manadiver',
				mc_skills: ['Wild Magica'],
				mainhand_note: 'QA mainhand',
				grid_id: grid.id,
				characters: [{ slotIndex: 0, characterId: character!.id, isEssential: true }]
			} as any
		});
		teamId = teamBody.data.id;

		await page.reload({ waitUntil: 'domcontentloaded' });
		await page.getByRole('button', { name: /Review delete safety/i }).click();
		await expect(page.getByRole('heading', { name: /Delete Fire QA Grid Edited/i })).toBeVisible();
		await expect(page.getByText('Deletion blocked because this grid is linked to teams.')).toBeVisible();
		await expect(page.getByText(`Fire Linked Delete QA ${stamp}`)).toBeVisible();
		await expect(page.getByRole('button', { name: /Confirm delete/i })).toBeDisabled();
	} finally {
		if (teamId) await deleteTeam(page, teamId);
		await deleteFireGrid(page, grid.id);
	}
});

test('Fire teams page persists URL element and summarizes collapsed cards', async ({ page }) => {
	const character = await firstOwned<{ id: number; name: string }>(page, '/api/characters?owned=true&limit=1');
	test.skip(!character, 'Fire team smoke test requires at least one owned character.');

	const stamp = Date.now();
	const grid = await createFireGrid(page, `Fire Team QA Grid ${stamp}`);
	let teamId: number | null = null;

	try {
		await page.goto('/teams?element=Fire', { waitUntil: 'domcontentloaded' });
		await expect(page.getByRole('button', { name: 'Fire, selected' })).toBeVisible();
		await page.reload({ waitUntil: 'domcontentloaded' });
		await expect(page.getByRole('button', { name: 'Fire, selected' })).toBeVisible();

		await page.goto('/teams?element=InvalidElement', { waitUntil: 'domcontentloaded' });
		await expect(page.getByRole('button', { name: 'Earth, selected' })).toBeVisible();
		await expect(page).toHaveURL(/\/teams\?element=Earth$/);
		await page.goto('/teams?element=Fire', { waitUntil: 'domcontentloaded' });

		await page.getByRole('button', { name: 'Water' }).click();
		await expect(page).toHaveURL(/\/teams\?element=Water$/);
		await page.getByRole('button', { name: 'Fire' }).click();
		await expect(page).toHaveURL(/\/teams\?element=Fire$/);

		await page.getByRole('button', { name: 'New Team' }).click();
		await page.getByLabel('Name').fill(`Fire Team QA ${stamp}`);
		await chooseFirstSearchableOption(page, 'Linked grid', `Fire Team QA Grid ${stamp}`);
		await page.getByLabel('MC Class').fill('Manadiver');
		await page.getByLabel('Skill 1').fill('Wild Magica');
		await page.getByLabel('Mainhand Note').fill('QA mainhand label');
		await chooseFirstSearchableOption(page, 'Team slot Front 1');
		await page.getByRole('button', { name: 'Save Team' }).click();
		await expect(page.getByText('Team saved.')).toBeVisible();

		const teamsBody = await apiJson<{ data: Array<{ id: number; name: string }> }>(page, '/api/teams?element=Fire');
		teamId = teamsBody.data.find((team) => team.name === `Fire Team QA ${stamp}`)?.id ?? null;

		const card = page.getByRole('button', { name: new RegExp(`Expand Fire Team QA ${stamp} team details`) });
		await expect(card).toBeVisible();
		await expect(card.getByText('MC:')).toBeVisible();
		await expect(card.getByText('Grid:')).toBeVisible();
		await expect(card.getByText('Front:')).toBeVisible();
		await expect(card.getByText('Back:')).toBeVisible();
		await expect(card.getByText('Mainhand:')).toBeVisible();
		await expect(card.getByText('QA mainhand label')).toBeVisible();
	} finally {
		if (teamId) await deleteTeam(page, teamId);
		await deleteFireGrid(page, grid.id);
	}
});

test('Fire grid and teams pages render in mobile and manual night theme compatibility smoke', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/grids/Fire');
	await expect(page.getByRole('heading', { name: /Fire Grids/i })).toBeVisible();

	await page.goto('/teams?element=Fire');
	await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'night'));
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
	await expect(page.getByRole('heading', { name: /^Teams$/i })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Fire, selected' })).toBeVisible();
});

test('roster pages expose stable filter controls', async ({ page }) => {
	const routes = [
		{
			path: '/roster/characters',
			heading: /^Characters$/i,
			controls: ['Search Name']
		},
		{
			path: '/roster/summons',
			heading: /^Summons$/i,
			controls: ['Search Name']
		},
		{
			path: '/roster/weapons',
			heading: /^Weapons$/i,
			controls: ['Search Name']
		}
	] as const;

	for (const route of routes) {
		await page.goto(route.path, { waitUntil: 'domcontentloaded' });
		await expect(page.getByRole('heading', { name: route.heading })).toBeVisible();

		if ((await page.getByText('Search Name', { exact: true }).count()) === 0) {
			await expect(page.getByRole('link', { name: /Go to Sync Tool/i })).toBeVisible();
			continue;
		}

		for (const control of route.controls) {
			await expectStableControl(page, control);
		}
	}
});

test('/setup page loads, requires validation steps, and buttons unlock', async ({ page }) => {
	await page.goto('/setup', { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: /Account Setup/i })).toBeVisible();

	// Test Reset Card
	const resetCard = page.locator('.card', { hasText: 'Reset to Clean Slate' });
	const resetButton = resetCard.getByRole('button', { name: 'Reset Account' });
	await expect(resetButton).toBeDisabled();

	const resetCheckbox = resetCard.locator('input[type="checkbox"].checkbox-error');
	await resetCheckbox.check();
	await expect(resetButton).toBeDisabled();

	const resetInput = resetCard.locator('input[type="text"]');
	await resetInput.fill('RESET TO CLEAN SLATE');
	await expect(resetButton).toBeEnabled();

	// Test Seed Card
	const seedCard = page.locator('.card', { hasText: 'Create Simple Account' });
	const seedButton = seedCard.getByRole('button', { name: 'Initialize Starter Account' });
	await expect(seedButton).toBeDisabled();

	const seedCheckbox = seedCard.locator('input[type="checkbox"].checkbox-warning');
	await seedCheckbox.check();
	await expect(seedButton).toBeDisabled();

	const seedInput = seedCard.locator('input[type="text"]');
	await seedInput.fill('CREATE SIMPLE ACCOUNT');
	await expect(seedButton).toBeEnabled();
});

test('/backup page exposes a secondary link to the setup page', async ({ page }) => {
	await page.goto('/backup', { waitUntil: 'domcontentloaded' });
	const setupLink = page.getByRole('link', { name: 'Account setup utilities' });
	await expect(setupLink).toBeVisible();
	await setupLink.click();
	await expect(page).toHaveURL(/\/setup/);
});
