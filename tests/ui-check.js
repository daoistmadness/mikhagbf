import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';
const IS_HEADED = process.argv.includes('--headed');

async function runTests() {
  const browser = await chromium.launch({ headless: !IS_HEADED });
  const context = await browser.newContext();
  const page = await context.newPage();

  const results = [];
  const log = (name, passed, detail = '') => {
    results.push({ name, passed });
    console.log(`${passed ? '✓' : '✗'} ${name}${detail ? ': ' + detail : ''}`);
  };

  try {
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
        // Scroll up a bit first to ensure the sentinel isn't already "stuck" in intersecting state
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(500);
        
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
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

        const addCopyBtn = await page.locator('button:has-text("+ Add new uncap level")').isVisible();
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

    // 4. Grid Builder
    try {
      await page.goto(`${BASE_URL}/grids/Earth`);
      // Wait for loading to finish
      await page.waitForSelector('h2:has-text("Weapons")', { timeout: 5000 });
      
      const title = await page.innerText('h1');
      log('Grid Builder: Earth page loaded', title.includes('Earth'));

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
      const downloadBtn = await page.locator('button:has-text("Download roster JSON")');
      log('Export: page loaded', await downloadBtn.isVisible());

      await downloadBtn.click();
      // Check for error message
      const errorVisible = await page.locator('p.text-red-600').isVisible({ timeout: 2000 }).catch(() => false);
      log('Export: click download (no errors)', !errorVisible);
    } catch (err) {
      log('Export: stage failed', false, err.message);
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
