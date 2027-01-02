import { defineConfig, devices } from '@playwright/test';
import { lstatSync, realpathSync } from 'node:fs';
import { basename, resolve, sep } from 'node:path';
import { E2E_BASE_URL } from './tests/e2e-url';

const isCI = !!process.env.CI;
const e2eStage = process.env.E2E_STAGE ?? 'e2e';
const isolatedRoot = process.env.E2E_ISOLATED_ROOT;

if (e2eStage !== 'e2e') {
	throw new Error(`E2E_STAGE must be e2e, received: ${e2eStage}`);
}
if (!isolatedRoot) {
	throw new Error('Playwright E2E must run through `bun run test:e2e:isolated`.');
}
const resolvedIsolatedRoot = realpathSync(resolve(isolatedRoot));
const repositoryRoot = realpathSync(import.meta.dirname);
if (
	!basename(resolvedIsolatedRoot).startsWith('mikhagbf-e2e-') ||
	resolvedIsolatedRoot === repositoryRoot ||
	resolvedIsolatedRoot.startsWith(`${repositoryRoot}${sep}`)
) {
	throw new Error('E2E_ISOLATED_ROOT must be outside the repository and use the isolated-runner prefix.');
}

const alchemyDir = resolve(resolvedIsolatedRoot, '.alchemy');
const alchemyEnvFile = resolve(resolvedIsolatedRoot, '.env');
function assertChildPathIsIsolated(path: string, label: string) {
	try {
		lstatSync(path);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
		throw error;
	}
	const resolvedPath = realpathSync(path);
	if (resolvedPath !== resolvedIsolatedRoot && !resolvedPath.startsWith(`${resolvedIsolatedRoot}${sep}`)) {
		throw new Error(`${label} must resolve inside E2E_ISOLATED_ROOT.`);
	}
}
assertChildPathIsIsolated(alchemyDir, 'ALCHEMY_DIR');
assertChildPathIsIsolated(alchemyEnvFile, 'ALCHEMY_ENV_FILE');
if (resolve(process.env.ALCHEMY_DIR ?? alchemyDir) !== alchemyDir) {
	throw new Error('ALCHEMY_DIR must stay inside E2E_ISOLATED_ROOT.');
}
if (resolve(process.env.ALCHEMY_ENV_FILE ?? alchemyEnvFile) !== alchemyEnvFile) {
	throw new Error('ALCHEMY_ENV_FILE must stay inside E2E_ISOLATED_ROOT.');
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

const webServerEnv = stringEnv({
	...process.env,
	ALCHEMY_STAGE: e2eStage,
	ALCHEMY_DIR: alchemyDir,
	ALCHEMY_ENV_FILE: alchemyEnvFile,
	PORT: e2eUrl.port,
	ALCHEMY_DEV_PORT: e2eUrl.port,
	BASE_URL: E2E_BASE_URL,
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
