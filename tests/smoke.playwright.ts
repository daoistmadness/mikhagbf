import { expect, test, type Page } from '@playwright/test';

const PRIMARY_ROUTES = [
	{
		path: '/',
		heading: /GBF roster manager/i,
		stableText: 'Quick Actions'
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
		stableText: 'Registry Audit'
	},
	{
		path: '/export',
		heading: /^Export$/i,
		stableText: 'Generate Export JSON'
	},
	{
		path: '/roster/characters',
		heading: /^Characters$/i,
		stableText: 'Search Name'
	},
	{
		path: '/roster/summons',
		heading: /^Summons$/i,
		stableText: 'Search Name'
	},
	{
		path: '/roster/weapons',
		heading: /^Weapons$/i,
		stableText: 'Search Name'
	}
] as const;

async function visitAndAssert(page: Page, path: string, heading: RegExp, stableText: string) {
	await page.goto(path, { waitUntil: 'domcontentloaded' });
	await expect(page.getByRole('heading', { name: heading })).toBeVisible();
	await expect(page.getByText(stableText, { exact: true })).toBeVisible();
}

test('app shell loads with stable navigation', async ({ page }) => {
	await page.goto('/', { waitUntil: 'domcontentloaded' });

	await expect(page).toHaveTitle(/GBF Roster Manager|Dashboard/i);
	await expect(page.getByRole('heading', { name: /GBF roster manager/i })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Characters', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Grids', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'Teams', exact: true })).toBeVisible();
	await expect(page.locator('aside').getByRole('link', { name: 'AI Export', exact: true })).toBeVisible();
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
	await expect(page.getByRole('heading', { name: /GBF roster manager/i })).toBeVisible();
});

test('SearchableSelect opens on the teams page', async ({ page }) => {
	await page.goto('/teams', { waitUntil: 'domcontentloaded' });

	await expect(page.getByRole('heading', { name: /^Teams$/i })).toBeVisible();
	await page.getByRole('button', { name: 'New Team' }).click();

	const gridSelect = page.getByRole('button', { name: 'Linked grid' });
	await expect(gridSelect).toBeVisible();
	await gridSelect.click();

	await expect(page.getByRole('listbox')).toBeVisible();
	await expect(page.getByLabel('Linked grid search')).toBeVisible();
});

test('roster pages expose stable filter controls', async ({ page }) => {
	const routes = [
		{
			path: '/roster/characters',
			heading: /^Characters$/i,
			controls: ['Search Name', 'Element', 'Version']
		},
		{
			path: '/roster/summons',
			heading: /^Summons$/i,
			controls: ['Search Name', 'Element', 'Series']
		},
		{
			path: '/roster/weapons',
			heading: /^Weapons$/i,
			controls: ['Search Name', 'Element', 'Type', 'Series']
		}
	] as const;

	for (const route of routes) {
		await page.goto(route.path, { waitUntil: 'domcontentloaded' });
		await expect(page.getByRole('heading', { name: route.heading })).toBeVisible();

		for (const control of route.controls) {
			await expect(page.getByLabel(control)).toBeVisible();
		}
	}
});
