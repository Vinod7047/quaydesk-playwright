// Checks a deployed copy of the app: LIVE_URL=https://your-app.vercel.app npm run test:live
import { defineConfig, devices } from '@playwright/test';

if (!process.env.LIVE_URL) throw new Error('Set LIVE_URL to the address of the deployed app.');

export default defineConfig({
  testDir: './tests/live',
  retries: 1,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { ...devices['Desktop Chrome'], baseURL: process.env.LIVE_URL, trace: 'retain-on-failure' },
});
