import { defineConfig, devices } from '@playwright/test';
import { E2E_BASE_URL } from './tests/e2e-url';

const isCI = !!process.env.CI;
const e2eStage = process.env.E2E_STAGE ?? 'e2e';

if (!/^[a-z0-9_-]+$/.test(e2eStage) || /^(production|prod)$/i.test(e2eStage)) {
	throw new Error(`Invalid E2E_STAGE: ${e2eStage}`);
}

export default defineConfig({
	testDir: './tests',
	testMatch: /.*\.playwright\.ts/,
	timeout: 30_000,
	fullyParallel: false,
	workers: 1,
	expect: {
		timeout: 7_500
	},
	retries: isCI ? 1 : 0,
	forbidOnly: isCI,
	reporter: [
		['list'],
		['html', { open: 'never' }]
	],
	globalSetup: './tests/e2e-global-setup.ts',
  use: {
    baseURL: E2E_BASE_URL,
		trace: 'retain-on-failure',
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
		command: `ALCHEMY_STAGE=${e2eStage} bash ./start-dev.sh up`,
		url: 'http://127.0.0.1:3000/api/health',
		reuseExistingServer: false,
		timeout: 120_000,
		stdout: 'pipe',
		stderr: 'pipe',
		gracefulShutdown: {
			signal: 'SIGTERM',
			timeout: 5_000
		}
	}
});
