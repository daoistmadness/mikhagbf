// @ts-nocheck
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const IS_HEADED = process.argv.includes('--headed');

async function runTests() {
  const browser = await chromium.launch({
    headless: !IS_HEADED,
    args: ['--disable-setuid-sandbox', '--disable-seccomp-filter-sandbox']
  });
  const context = await browser.newContext();
  const page = await context.newPage();

  const results = [];
  const log = (name, passed, detail = '') => {
    results.push({ name, passed });
    console.log(`${passed ? '✓' : '✗'} ${name}${detail ? ': ' + detail : ''}`);
  };

  try {
    // 0. Dashboard
    try {
      await page.goto(`${BASE_URL}/`);
      await page.waitForSelector('h1:has-text("GBF roster manager")', { timeout: 5000 });
      log('Dashboard: page loaded', true);

      const dashboardLinks = [
        ['Sync Wiki Data', '/sync-tool'],
        ['Mark Owned Characters', '/roster/characters'],
        ['Build Grids', '/grids'],
        ['Build Teams', '/teams'],
        ['Check Readiness', '/readiness'],
        ['AI Export', '/export']
      ];

      for (const [label, href] of dashboardLinks) {
        const link = page.locator(`a[href="${href}"]:has-text("${label}")`).first();
        log(`Dashboard: ${label} link exists`, await link.isVisible());
      }
    } catch (err) {
      log('Dashboard: stage failed', false, err.message);
    }

    // 1. Characters Page
    try {
      await page.goto(`${BASE_URL}/roster/characters`);
      await page.waitForSelector('h1:has-text("Characters")', { timeout: 5000 });
      // Wait for at least one row or the "empty" message
      await page.waitForSelector('tbody tr.hover\\:bg-slate-50, tr:has-text("No characters found")', { timeout: 5000 });
      
      const rowCount = await page.locator('tbody tr.hover\\:bg-slate-50').count();
      log('Characters: page loaded', true);
      log('Characters: rows visible', rowCount > 0, `found ${rowCount} rows`);

      // Infinite scroll test
      const totalText = await page.innerText('span:has-text("Total:")');
      const totalRows = parseInt(totalText.replace(/\D/g, ''), 10);

      if (totalRows > 50) {
        // Scroll the app's main pane, not window; the layout uses an internal overflow container.
        await page.locator('main').evaluate((node) => {
          node.scrollTo(0, 0);
        });
        await page.waitForTimeout(500);
        
        await page.locator('main').evaluate((node) => {
          node.scrollTo(0, node.scrollHeight);
        });
        await page.waitForTimeout(1500); // headless scroll needs settle time
        
        const newRowCount = await page.locator('tbody tr.hover\\:bg-slate-50').count();
        if (newRowCount > rowCount) {
          log('Characters: infinite scroll triggered', true, `count went from ${rowCount} to ${newRowCount}`);
        } else {
          log('Characters: infinite scroll failed', false, 'Infinite scroll did not load more rows');
        }
      } else {
        log('Characters: infinite scroll skipped', true, `Not enough data to test infinite scroll (Total: ${totalRows})`);
      }

      const filterExists = await page.locator('#element').isVisible();
      log('Characters: element filter exists', filterExists);
    } catch (err) {
      log('Characters: stage failed', false, err.message);
    }

    // 2. Weapons Page
    try {
      await page.goto(`${BASE_URL}/roster/weapons`);
      await page.waitForSelector('h1:has-text("Weapons")', { timeout: 5000 });
      // Wait for rows
      await page.waitForSelector('tbody tr.cursor-pointer, tr:has-text("No weapons found")', { timeout: 5000 });
      
      const rowCount = await page.locator('tbody tr.cursor-pointer').count();
      log('Weapons: page loaded', true);
      log('Weapons: rows visible', rowCount > 0, `found ${rowCount} rows`);

      // Expand row
      if (rowCount > 0) {
        await page.locator('tbody tr.cursor-pointer').first().click();
        await page.waitForSelector('tr.bg-slate-50\\/50', { timeout: 5000 });
        const expandedVisible = await page.locator('tr.bg-slate-50\\/50').isVisible();
        log('Weapons: row expanded', expandedVisible);

        const addCopyBtn = await page.locator('button:has-text("+ Add dropped 0★ copy")').isVisible();
        log('Weapons: add copy button exists', addCopyBtn);
      }
    } catch (err) {
      log('Weapons: stage failed', false, err.message);
    }

    // 3. Summons Page
    try {
      await page.goto(`${BASE_URL}/roster/summons`);
      await page.waitForSelector('h1:has-text("Summons")', { timeout: 5000 });
      await page.waitForSelector('tbody tr.cursor-pointer, tr:has-text("No summons found")', { timeout: 5000 });
      
      const rowCount = await page.locator('tbody tr.cursor-pointer').count();
      log('Summons: page loaded', true);
      log('Summons: rows visible', rowCount > 0, `found ${rowCount} rows`);
      
      if (rowCount > 0) {
        await page.locator('tbody tr.cursor-pointer').first().click();
        await page.waitForSelector('tr.bg-slate-50\\/50', { timeout: 5000 });
        const expandedVisible = await page.locator('tr.bg-slate-50\\/50').isVisible();
        log('Summons: row expanded', expandedVisible);
      }
    } catch (err) {
      log('Summons: stage failed', false, err.message);
    }

    // 3b. Teams Page
    try {
      const teamElement = 'Earth';
      const teamRoute = async (route) => {
        if (route.request().method() !== 'GET') return route.fallback();
        await route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            data: [
              {
                id: 9999,
                name: 'UI Test Team',
                element: teamElement,
                type: 'FA',
                mcClass: '',
                mcSkills: [],
                mcNotes: '',
                mainhandNote: '',
                gridId: null,
                notes: '',
                grid: null,
                characters: []
              }
            ]
          })
        });
      };
      const context = page.context();
      await context.route('**/api/teams*', teamRoute);

      await page.goto(`${BASE_URL}/teams?element=${teamElement}`);
      await page.waitForSelector('h1:has-text("Teams")', { timeout: 5000 });
      await page.waitForSelector('text=UI Test Team', { timeout: 5000 });
      log('Teams: page loaded', true);

      const teamNameVisible = await page.getByText('UI Test Team').first().isVisible();
      const badgeVisible = await page.getByText('Missing grid').first().isVisible();

      log('Teams: card visible', teamNameVisible);
      log('Teams: completeness badge visible', badgeVisible);
      await context.unroute('**/api/teams*', teamRoute);
    } catch (err) {
      log('Teams: stage failed', false, err.message);
    }

    // 4. Grid Builder
    try {
      await page.goto(`${BASE_URL}/grids/Earth`);
      // Wait for loading to finish
      await page.waitForSelector('h2:has-text("Weapons")', { timeout: 5000 });
      
      const title = await page.innerText('h1');
      log('Grid Builder: Earth page loaded', title.includes('Earth'));
      log('Grid Builder: weapon counter visible', await page.getByText(/Weapons \d+\/13/).first().isVisible());
      log('Grid Builder: summon counter visible', await page.getByText(/Summons \d+\/8/).first().isVisible());
      log('Grid Builder: basic slot counter visible', await page.getByText(/Basic Slots \d+\/9/).first().isVisible());
      log('Grid Builder: sub aura counter visible', await page.getByText(/Sub Aura \d+\/2/).first().isVisible());

      const mainhandDropdown = await page.locator('label:has-text("Mainhand") + select').isVisible();
      log('Grid Builder: mainhand dropdown exists', mainhandDropdown);

      const hasOptions = await page.locator('label:has-text("Mainhand") + select option:not([value=""])').count();
      log('Grid Builder: owned weapons in dropdown', hasOptions > 0, `found ${hasOptions} options`);

      const hlIndicator = await page.locator('span:has-text("Highlander ✓"), span:has-text("Duplicates Detected"), span:has-text("Empty Grid")').isVisible();
      log('Grid Builder: highlander indicator exists', hlIndicator);
    } catch (err) {
      log('Grid Builder: stage failed', false, err.message);
    }

    // 5. Export Page
    try {
      await page.goto(`${BASE_URL}/export`);
      const downloadBtn = await page.locator('button:has-text("Generate Export JSON")');
      log('Export: page loaded', await downloadBtn.isVisible());

      const helperTexts = [
        'Full export can be large. For raid or team-building questions, Element Package is usually better.',
        'Best for whole-account planning. Largest payload.',
        'Best for roster checks and collection gaps.',
        'Best for building a team from one element.',
        'Best for reviewing an existing saved team.',
        'Best for tactical AI advice on one element. Includes roster, team, grid, weapons, and summons for that element.'
      ];

      for (const text of helperTexts) {
        log(`Export: helper text visible - ${text.slice(0, 32)}`, await page.getByText(text).first().isVisible());
      }

      await downloadBtn.click();
      // Check for error message
      const errorVisible = await page.locator('p.text-red-600').isVisible({ timeout: 2000 }).catch(() => false);
      log('Export: click download (no errors)', !errorVisible);
    } catch (err) {
      log('Export: stage failed', false, err.message);
    }

    // 6. Recurring Tasks
    try {
      await page.goto(`${BASE_URL}/recurring-tasks`);
      await page.waitForSelector('h1:has-text("Recurring Tasks")', { timeout: 5000 });
      log('Recurring Tasks: page loaded', true);
      log('Recurring Tasks: remaining high priority section visible', await page.getByRole('heading', { name: 'Remaining High Priority' }).isVisible());

      const dailyTask = page.locator('[data-task-title="Check Home Page / login rewards / news"]');
      await dailyTask.waitFor({ timeout: 5000 });
      const toggle = dailyTask.locator('button[aria-label^="Toggle"]');
      await toggle.click();
      await page.waitForFunction(() => {
        const button = document.querySelector('[data-task-title="Check Home Page / login rewards / news"] button[aria-label^="Toggle"]');
        return button?.textContent?.includes('OK');
      });
      log('Recurring Tasks: daily task completed', true);
      await toggle.click();
      await page.waitForFunction(() => {
        const button = document.querySelector('[data-task-title="Check Home Page / login rewards / news"] button[aria-label^="Toggle"]');
        return !button?.textContent?.includes('OK');
      });
      log('Recurring Tasks: daily task uncompleted', true);

      await page.getByRole('button', { name: 'weekly', exact: true }).click();
      log('Recurring Tasks: weekly defaults visible', await page.locator('[data-task-title="Clear Weekly Skyscope Missions"]').isVisible());
      await page.getByRole('button', { name: 'monthly', exact: true }).click();
      log('Recurring Tasks: monthly defaults visible', await page.locator('[data-task-title="Clear Monthly Skyscope Missions"]').isVisible());
      log('Recurring Tasks: customize button visible', await page.getByRole('button', { name: 'Customize', exact: true }).first().isVisible());

      await page.getByRole('button', { name: 'daily', exact: true }).click();
      await dailyTask.getByRole('button', { name: 'Disable', exact: true }).click();
      await dailyTask.waitFor({ state: 'hidden', timeout: 5000 });
      log('Recurring Tasks: disabled task hidden', true);
      await page.getByLabel('Hide disabled tasks').uncheck();
      log('Recurring Tasks: disabled task can be revealed', await dailyTask.isVisible());
      await dailyTask.getByRole('button', { name: 'Enable', exact: true }).click();

      const validationResults = await page.evaluate(async () => {
        const taskResponse = await fetch('/api/recurring-tasks?frequency=daily');
        const taskPayload = await taskResponse.json();
        const task = taskPayload.data[0];

        const completeResponse = await fetch(`/api/recurring-tasks/${task.id}/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });

        const skipResponse = await fetch(`/api/recurring-tasks/${task.id}/skip`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ period_key: task.period_key, skip_reason: 'Validation test skip' })
        });
        const skipPayload = await skipResponse.json();

        const invalidCustomizeResponse = await fetch(`/api/recurring-tasks/${task.id}/customize`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ custom_priority: 'urgent' })
        });

        const validCustomizeResponse = await fetch(`/api/recurring-tasks/${task.id}/customize`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            is_enabled: task.is_enabled,
            custom_priority: task.effective_priority,
            custom_notes: task.custom_notes
          })
        });

        await fetch(`/api/recurring-tasks/${task.id}/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ period_key: task.period_key })
        });
        await fetch(`/api/recurring-tasks/${task.id}/uncomplete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ period_key: task.period_key })
        });

        return {
          completeOk: completeResponse.ok,
          skipOk: skipResponse.ok && skipPayload.data?.skipReason === 'Validation test skip',
          invalidCustomizeRejected: invalidCustomizeResponse.status === 400,
          validCustomizeOk: validCustomizeResponse.ok
        };
      });
      log('Recurring Tasks API: complete accepts empty JSON body', validationResults.completeOk);
      log('Recurring Tasks API: skip accepts skip reason', validationResults.skipOk);
      log('Recurring Tasks API: invalid customize priority rejected', validationResults.invalidCustomizeRejected);
      log('Recurring Tasks API: valid customize priority accepted', validationResults.validCustomizeOk);

      const recurringExport = await page.evaluate(async () => {
        const response = await fetch('/api/export/roster');
        return response.json();
      });
      log('Export: recurring summary included', Boolean(recurringExport.recurring_tasks?.summary));

      const exportPage = await page.goto(`${BASE_URL}/export`);
      await page.selectOption('select', 'owned-characters');
      const exportTypeSelected = await page.locator('select').first().inputValue();
      log('Export page: scoped export type selectable', exportTypeSelected === 'owned-characters');
    } catch (err) {
      log('Recurring Tasks: stage failed', false, err.message);
    }

  } catch (err) {
    console.error('Critical failure:', err);
  } finally {
    await browser.close();
    
    const passedCount = results.filter(r => r.passed).length;
    console.log('\nSummary:');
    console.log(`  Passed: ${passedCount}/${results.length}`);
    console.log(`  Failed: ${results.length - passedCount}`);
    
    process.exit(results.length - passedCount === 0 ? 0 : 1);
  }
}

runTests();
