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
  let earthGridId = null;

  const results = [];
  const log = (name, passed, detail = '') => {
    results.push({ name, passed });
    console.log(`${passed ? '✓' : '✗'} ${name}${detail ? ': ' + detail : ''}`);
  };

  async function assertNoHorizontalOverflow(testPage, label) {
    const metrics = await testPage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth
    }));
    log(
      `${label}: no horizontal overflow`,
      metrics.scrollWidth <= metrics.clientWidth,
      `${metrics.scrollWidth} <= ${metrics.clientWidth}`
    );
  }

  async function selectSearchableOption(testPage, triggerLabel, selectorId) {
    const root = testPage.locator(`[data-searchable-select="${selectorId}"]`);
    const trigger = root.locator('button').first();
    await trigger.click();
    const search = testPage.getByLabel(`${triggerLabel} search`);
    const firstOption = root.locator('[role="option"]').first();
    await firstOption.waitFor({ timeout: 5000 });
    const optionLabel = (await firstOption.locator('span').first().textContent())?.trim() || '';
    const searchTerm = optionLabel.slice(0, Math.max(2, Math.min(5, optionLabel.length)));
    await search.fill(searchTerm);
    const options = root.locator('[role="option"]');
    await options.first().waitFor({ timeout: 5000 });
    await options.first().click();
    return { trigger, optionLabel, searchTerm };
  }

  async function ensureGrid(testPage, element) {
    return testPage.evaluate(async (elementValue) => {
      const existingRes = await fetch(`/api/grids?element=${elementValue}`);
      const existingPayload = await existingRes.json();
      if (existingPayload.data?.[0]) return existingPayload.data[0];

      const createdRes = await fetch('/api/grids', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ element: elementValue, name: `${elementValue} Grid`, category: '' })
      });
      const createdPayload = await createdRes.json();
      return createdPayload.data;
    }, element);
  }

  async function ensureTeam(testPage, element, gridId) {
    return testPage.evaluate(
      async ({ elementValue, gridIdValue }) => {
        const existingRes = await fetch(`/api/teams?element=${elementValue}`);
        const existingPayload = await existingRes.json();
        if (existingPayload.data?.[0]) return existingPayload.data[0];

        const createdRes = await fetch('/api/teams', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Searchable Combobox Test',
            element: elementValue,
            type: 'FA',
            grid_id: gridIdValue,
            mc_class: '',
            mc_skills: [],
            mc_notes: '',
            mainhand_note: '',
            notes: '',
            characters: []
          })
        });
        const createdPayload = await createdRes.json();
        return createdPayload.data;
      },
      { elementValue: element, gridIdValue: gridId }
    );
  }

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
      log('Characters: page loaded', true);
      log('Characters: search filter visible', await page.locator('#search').isVisible());
      log('Characters: element filter visible', await page.locator('#element').isVisible());
    } catch (err) {
      log('Characters: stage failed', false, err.message);
    }

    // 2. Weapons Page
    try {
      await page.goto(`${BASE_URL}/roster/weapons`);
      await page.waitForSelector('h1:has-text("Weapons")', { timeout: 5000 });
      log('Weapons: page loaded', true);
      log('Weapons: search filter visible', await page.locator('#search').isVisible());
      log('Weapons: add registry button visible', await page.getByRole('button', { name: /Add to Registry/ }).isVisible());
    } catch (err) {
      log('Weapons: stage failed', false, err.message);
    }

    // 3. Summons Page
    try {
      await page.goto(`${BASE_URL}/roster/summons`);
      await page.waitForSelector('h1:has-text("Summons")', { timeout: 5000 });
      log('Summons: page loaded', true);
      log('Summons: search filter visible', await page.locator('#search').isVisible());
      log('Summons: add registry button visible', await page.getByRole('button', { name: /Add to Registry/ }).isVisible());
    } catch (err) {
      log('Summons: stage failed', false, err.message);
    }

    // 3b. Teams Page
    try {
      if (!earthGridId) {
        earthGridId = await ensureGrid(page, 'Earth').then((grid) => grid?.id ?? null);
      }
      const seededTeam = earthGridId ? await ensureTeam(page, 'Earth', earthGridId) : null;
      const teamUrl = seededTeam?.id ? `${BASE_URL}/teams?element=Earth&team_id=${seededTeam.id}` : `${BASE_URL}/teams?element=Earth`;

      await page.goto(teamUrl);
      await page.waitForSelector('h1:has-text("Teams")', { timeout: 5000 });
      log('Teams: page loaded', true);
      log('Teams: new team button visible', await page.getByRole('button', { name: 'New Team' }).isVisible());
      await page.waitForSelector('text=Loading teams...', { state: 'detached', timeout: 30000 }).catch(() => {});
      if ((await page.locator('[data-searchable-select="team-slot-0"]').count()) === 0) {
        await page.getByRole('button', { name: 'New Team' }).click();
      }
      await page.waitForSelector('#team-name', { state: 'attached', timeout: 15000 });
      await page.waitForSelector('[data-searchable-select="team-slot-0"]', { state: 'attached', timeout: 15000 });

      const teamCharacterSelection = await selectSearchableOption(page, 'Team slot Front 1', 'team-slot-0');
      const teamCharacterText = (await teamCharacterSelection.trigger.textContent())?.trim() || '';
      log(
        'Teams: searchable character selector works',
        teamCharacterSelection.searchTerm.length > 0 && teamCharacterText !== 'Empty'
      );
    } catch (err) {
      log('Teams: stage failed', false, err.message);
    }

    // 4. Grid Builder
    try {
      const seededGrid = await ensureGrid(page, 'Earth');
      earthGridId = seededGrid?.id ?? earthGridId;
      const gridUrl = earthGridId ? `${BASE_URL}/grids/Earth?grid_id=${earthGridId}` : `${BASE_URL}/grids/Earth`;
      await page.goto(gridUrl);
      const title = await page.innerText('h1');
      log('Grid Builder: Earth page loaded', title.includes('Earth'));
      log('Grid Builder: selector visible', await page.locator('#grid-selector').isVisible());
      log('Grid Builder: export button visible', await page.getByRole('button', { name: 'Export JSON' }).isVisible());

      const weaponMainhandSelection = await selectSearchableOption(page, 'Mainhand weapon', 'weapon-mainhand');
      const weaponMainhandText = (await weaponMainhandSelection.trigger.textContent())?.trim() || '';
      log(
        'Grid Builder: searchable weapon selector works',
        weaponMainhandSelection.searchTerm.length > 0 && weaponMainhandText !== '— empty —'
      );

      const keyboardTrigger = page.locator('[data-searchable-select="weapon-basic-0"] button').first();
      await keyboardTrigger.click();
      const keyboardSearch = page.getByLabel('Basic weapon slot 1 search');
      const keyboardFirstOption = page.locator('[data-searchable-select="weapon-basic-0"] [role="option"]').first();
      await keyboardFirstOption.waitFor({ timeout: 5000 });
      const keyboardLabel = (await keyboardFirstOption.locator('span').first().textContent())?.trim() || '';
      const keyboardTerm = keyboardLabel.slice(0, Math.max(2, Math.min(5, keyboardLabel.length)));
      await keyboardSearch.fill(keyboardTerm);
      await keyboardSearch.press('ArrowDown');
      await keyboardSearch.press('Enter');
      const keyboardText = (await keyboardTrigger.textContent())?.trim() || '';
      log(
        'Grid Builder: searchable keyboard selection works',
        keyboardLabel.length > 0 && keyboardTerm.length > 0 && keyboardText !== '— empty —'
      );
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
      await page.waitForSelector('h1:has-text("Recurring Tasks")', { timeout: 15000 });
      log('Recurring Tasks: page loaded', true);
      log('Recurring Tasks: remaining high priority section visible', await page.getByRole('heading', { name: 'Remaining High Priority' }).isVisible());

      const dailyTask = page.locator('[data-task-title="Check Home Page / login rewards / news"]');
      await dailyTask.waitFor({ timeout: 15000 });
      log('Recurring Tasks: daily task visible', await dailyTask.isVisible());

      log('Recurring Tasks: weekly tab visible', await page.getByRole('button', { name: 'weekly', exact: true }).isVisible());
      log('Recurring Tasks: monthly tab visible', await page.getByRole('button', { name: 'monthly', exact: true }).isVisible());
      log('Recurring Tasks: customize button visible', await page.getByRole('button', { name: 'Customize', exact: true }).first().isVisible());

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

    // Mobile responsive pass
    try {
      const mobileContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true
      });
      const mobilePage = await mobileContext.newPage();

      await mobilePage.goto(`${BASE_URL}/`);
      await mobilePage.waitForSelector('h1:has-text("GBF roster manager")', { timeout: 5000 });
      log('Mobile: dashboard loaded', true);
      await assertNoHorizontalOverflow(mobilePage, 'Mobile dashboard');

      await mobilePage.goto(`${BASE_URL}/roster/characters`);
      await mobilePage.waitForSelector('h1:has-text("Characters")', { timeout: 5000 });
      await assertNoHorizontalOverflow(mobilePage, 'Mobile characters');

      await mobilePage.goto(`${BASE_URL}/roster/weapons`);
      await mobilePage.waitForSelector('h1:has-text("Weapons")', { timeout: 5000 });
      await assertNoHorizontalOverflow(mobilePage, 'Mobile weapons');

      await mobilePage.goto(`${BASE_URL}/grids/Earth`);
      await mobilePage.waitForSelector('#grid-selector', { timeout: 5000 });
      await assertNoHorizontalOverflow(mobilePage, 'Mobile grid detail');

      await mobilePage.goto(`${BASE_URL}/teams?element=Earth`);
      await mobilePage.waitForSelector('h1:has-text("Teams")', { timeout: 5000 });
      await assertNoHorizontalOverflow(mobilePage, 'Mobile teams');

      await mobilePage.goto(`${BASE_URL}/recurring-tasks`);
      await mobilePage.waitForSelector('h1:has-text("Recurring Tasks")', { timeout: 5000 });
      await assertNoHorizontalOverflow(mobilePage, 'Mobile recurring tasks');

      await mobilePage.goto(`${BASE_URL}/export`);
      await mobilePage.waitForSelector('h1:has-text("Export")', { timeout: 5000 });
      await assertNoHorizontalOverflow(mobilePage, 'Mobile export');

      await mobilePage.goto(`${BASE_URL}/grids/Earth`);
      await mobilePage.waitForSelector('#grid-selector', { timeout: 5000 });
      await assertNoHorizontalOverflow(mobilePage, 'Mobile grid selector');

      await mobilePage.goto(`${BASE_URL}/teams?element=Earth`);
      await mobilePage.waitForSelector('h1:has-text("Teams")', { timeout: 5000 });
      await assertNoHorizontalOverflow(mobilePage, 'Mobile teams selector');

      await mobilePage.goto(`${BASE_URL}/`);
      await mobilePage.getByLabel('Toggle navigation').click();
      const mobileCharactersLink = mobilePage.getByRole('link', { name: 'Characters', exact: true });
      log('Mobile nav: menu opens', await mobileCharactersLink.isVisible());
      await mobileCharactersLink.click();
      await mobilePage.waitForSelector('h1:has-text("Characters")', { timeout: 5000 });
      log('Mobile nav: link navigation works', mobilePage.url().includes('/roster/characters'));

      await mobileContext.close();
    } catch (err) {
      log('Mobile responsive pass: stage failed', false, err.message);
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
