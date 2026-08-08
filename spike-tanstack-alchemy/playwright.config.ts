import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.playwright\.ts/,
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:3001',
    trace: 'on-first-retry'
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ],
  webServer: {
    command: 'npx wrangler dev --port 3001 --persist-to ./wrangler-state',
    url: 'http://127.0.0.1:3001',
    reuseExistingServer: true,
    timeout: 30_000
  }
});
