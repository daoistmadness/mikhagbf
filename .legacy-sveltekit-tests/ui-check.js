// @ts-nocheck
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const IS_HEADED = process.argv.includes('--headed');

async function runTests() {
  const browser = await chromium.launch({
    headless: !IS_HEADED,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-seccomp-filter-sandbox'
    ]
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 }
  });
  const page = await context.newPage();
  let earthGridId = null;

  const results = [];
  const log = (name, passed, detail = '') => {
    results.push({ name, passed });
    console.log(`${passed ? '✓' : '✗'} ${name}${detail ? ': ' + detail : ''}`);
  };

  async function verifySearchableSelectOpens(testPage, triggerLabel) {
    // Explicitly target the button trigger by its aria-label
    const trigger = testPage.getByRole('button', { name: triggerLabel }).first();
    await trigger.waitFor({ state: 'visible', timeout: 15000 });
    await trigger.click({ force: true });
    
    // The search input appears when the dropdown opens
    const search = testPage.getByLabel(`${triggerLabel} search`);
    await search.waitFor({ state: 'visible', timeout: 5000 });

    // Use a more specific selector for our custom button options to avoid hidden native <option> elements
    const optionSelector = 'button[role="option"]';
    
    await Promise.race([
      testPage.locator(optionSelector).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {}),
      testPage.getByText('No results').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {})
    ]);

    const optionsCount = await testPage.locator(optionSelector).count();
    if (optionsCount > 0) {
      const firstOption = testPage.locator(optionSelector).first();
      await firstOption.click();
      return { opened: true, selected: true };
    } else {
      await search.press('Escape');
      return { opened: true, selected: false };
    }
  }

  async function seedData(testPage) {
    return testPage.evaluate(async () => {
      // 1. Owned Earth Character
      const charRes = await fetch('/api/characters?element=Earth');
      const charData = await charRes.json();
      if (charData.data?.[0]) {
        await fetch('/api/characters', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: charData.data[0].id, is_owned: true })
        });
      }
      
      // 2. Earth Weapon Copy
      const weaponRes = await fetch('/api/weapons?element=Earth');
      const weaponData = await weaponRes.json();
      if (weaponData.data?.[0]) {
        await fetch(`/api/weapons/${weaponData.data[0].id}/copies`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stars: 0, quantity: 1 })
        });
      }

      // 3. Earth Grid
      const gridRes = await fetch('/api/grids', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ element: 'Earth', name: 'Test Grid' })
      });
      return await gridRes.json();
    });
  }

  try {
    // Stage 0: Dashboard
    await page.goto(`${BASE_URL}/`);
    await page.waitForSelector('h1:has-text("GBF roster manager")', { timeout: 15000 });
    log('Dashboard: loaded', true);

    const quickActions = page.locator('section:has(h2:text-is("Quick Actions"))');
    const dashboardLinks = [
      'Sync Wiki Data',
      'Mark Owned Characters',
      'Record Weapons',
      'Build Grids',
      'Build Teams',
      'Check Readiness',
      'AI Export'
    ];

    for (const label of dashboardLinks) {
      const link = quickActions.locator('a').filter({ hasText: label }).first();
      await link.waitFor({ state: 'attached', timeout: 5000 }).catch(() => {});
      log(`Dashboard: ${label} link visible`, await link.isVisible());
    }

    // Stage 1: Seeding
    const seed = await seedData(page);
    earthGridId = seed.data?.id;
    log('Seeding: Earth data prepared', !!earthGridId);

    // Stage 2: Teams
    await page.goto(`${BASE_URL}/teams?element=Earth`);
    // Wait for heading "Earth Teams"
    await page.waitForSelector('h1:has-text("Teams")', { timeout: 15000 });
    const teamNameInput = page.locator('#team-name');
    if (!(await teamNameInput.isVisible())) {
      await page.getByRole('button', { name: 'New Team' }).click();
    }
    await teamNameInput.waitFor({ state: 'visible', timeout: 10000 });
    const teamSlot = await verifySearchableSelectOpens(page, 'Team slot Front 1');
    log('Teams: searchable select works', teamSlot.opened);

    // Stage 3: Grid Builder
    await page.goto(`${BASE_URL}/grids/Earth${earthGridId ? '?grid_id=' + earthGridId : ''}`);
    // Wait for heading "Earth Grids"
    await page.waitForSelector('h1:has-text("Grids")', { timeout: 15000 });
    const gridSlot = await verifySearchableSelectOpens(page, 'Mainhand weapon');
    log('Grid Builder: searchable select works', gridSlot.opened);

    // Stage 4: Export
    await page.goto(`${BASE_URL}/export`);
    await page.waitForSelector('h2:has-text("Prompt Template Builder")', { timeout: 10000 });
    log('Export: prompt builder visible', true);
    await page.getByRole('button', { name: 'Preview JSON' }).click();
    await page.getByLabel('Your question').waitFor({ state: 'visible', timeout: 10000 });
    log('Export: prompt builder activated', true);

  } catch (err) {
    console.error('Test run error:', err);
    await page.screenshot({ path: 'test-failure.png' });
  } finally {
    await browser.close();
    const allPassed = results.length > 0 && results.every(r => r.passed);
    console.log(`\nFinal Score: ${results.filter(r => r.passed).length}/${results.length}`);
    process.exit(allPassed ? 0 : 1);
  }
}

runTests();
