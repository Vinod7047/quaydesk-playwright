import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';
import { BASE_URL, DB_FILE, PORT } from './tests/support/environment';

const isCI = Boolean(process.env.CI);

// Turns the .feature files into Playwright tests (the "bddgen" command does the work).
const bddTests = defineBddConfig({
  features: 'tests/bdd/*.feature',
  steps: ['tests/bdd/steps.ts', 'tests/support/fixtures.ts'],
});

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['blob'], ['github']] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'api', testDir: './tests/api' },
    { name: 'chromium', testDir: './tests/ui', use: devices['Desktop Chrome'] },
    { name: 'mobile', testDir: './tests/ui', grep: /@smoke/, use: devices['Pixel 7'] },
    { name: 'bdd', testDir: bddTests, use: devices['Desktop Chrome'] },
    // "npm test" leaves these two out to stay quick. CI and "npm run test:all-browsers" include them.
    { name: 'firefox', testDir: './tests/ui', grep: /@smoke/, use: devices['Desktop Firefox'] },
    { name: 'webkit', testDir: './tests/ui', grep: /@smoke/, use: devices['Desktop Safari'] },
  ],
  // Playwright starts the app on its own port with a fresh database, then stops it.
  webServer: {
    command: 'node tests/support/start-server.js',
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
    env: { PORT: String(PORT), DB_FILE, TEST_API: '1' },
  },
});
