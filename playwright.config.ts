import { defineConfig, devices } from '@playwright/test';
import { E2E_BASE_URL } from './tests/e2e-url';

const isCI = !!process.env.CI;
const e2eStage = process.env.E2E_STAGE ?? 'e2e';

if (e2eStage !== 'local' && e2eStage !== 'e2e') {
	throw new Error(`E2E_STAGE must be local or e2e, received: ${e2eStage}`);
}

const e2eUrl = new URL(E2E_BASE_URL);
if (!['127.0.0.1', 'localhost', '::1'].includes(e2eUrl.hostname)) {
	throw new Error(`E2E_BASE_URL must target a loopback host, received: ${e2eUrl.hostname}`);
}
if (e2eUrl.protocol !== 'http:') {
	throw new Error(`E2E_BASE_URL must use http on loopback, received: ${e2eUrl.protocol}`);
}

function stringEnv(source: NodeJS.ProcessEnv) {
	const result: Record<string, string> = {};
	for (const [key, value] of Object.entries(source)) {
		if (typeof value === 'string') result[key] = value;
	}
	return result;
}

const isolatedRoot = process.env.E2E_ISOLATED_ROOT;
const webServerEnv = stringEnv({
	...process.env,
	ALCHEMY_STAGE: e2eStage,
	PORT: e2eUrl.port,
	ALCHEMY_DEV_PORT: e2eUrl.port,
	BASE_URL: E2E_BASE_URL,
	...(isolatedRoot
		? {
				ALCHEMY_DIR: process.env.ALCHEMY_DIR ?? `${isolatedRoot}/.alchemy`,
				ALCHEMY_ENV_FILE: process.env.ALCHEMY_ENV_FILE ?? `${isolatedRoot}/.env`
			}
		: {})
});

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
		url: `${E2E_BASE_URL}/api/health`,
		env: webServerEnv,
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
