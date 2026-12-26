import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.DEMO_TEST_PORT) || 3000;
const BASE = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: 0,
  use: { baseURL: BASE, trace: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm dev --port ${PORT}`,
    url: BASE,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { DEMO_LLM_URL: '' },
  },
});
