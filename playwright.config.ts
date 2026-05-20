import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env.CI;

export default defineConfig({
	testDir: './tests',
	testMatch: /smoke\.playwright\.ts/,
	timeout: 30_000,
	expect: {
		timeout: 5_000
	},
	retries: isCI ? 1 : 0,
	forbidOnly: isCI,
	reporter: [
		['list'],
		['html', { open: 'never' }]
	],
	use: {
		baseURL: 'http://127.0.0.1:4173',
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
		video: 'retain-on-failure'
	},
	projects: [
		{
			name: 'chromium',
			use: {
				...devices['Desktop Chrome'],
				launchOptions: {
					args: [
						'--no-sandbox',
						'--disable-setuid-sandbox',
						'--disable-dev-shm-usage',
						'--disable-seccomp-filter-sandbox'
					]
				}
			}
		}
	],
	webServer: {
		command: 'bun run build && node node_modules/wrangler/bin/wrangler.js pages dev --local --persist-to ./wrangler-state --ip 127.0.0.1 --port 4173',
		url: 'http://127.0.0.1:4173',
		reuseExistingServer: !isCI,
		timeout: 120_000
	}
});
