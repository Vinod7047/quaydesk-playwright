import { expect, test } from '@playwright/test';
import { LoginPage } from '../pages/login-page';
import { PassListPage } from '../pages/pass-list-page';

// Read-only checks that are safe to run against the public demo.
test('the live demo answers and shows seeded passes', async ({ page, request }) => {
  expect(await (await request.get('/api/health')).json()).toEqual({ status: 'ok' });

  const login = new LoginPage(page);
  await login.open();
  await login.signIn('company', 'demo-pass');
  const list = new PassListPage(page);
  await expect(list.heading).toBeVisible();
  await expect(list.rows).not.toHaveCount(0);
});

test('the account factory for tests is switched off in public', async ({ request }) => {
  const response = await request.post('/api/test/accounts', { data: {} });
  expect(response.status()).toBe(401);
});
