import { expect, test } from '../support/fixtures';

test.describe('Signing in', () => {
  test('a company signs in with the form and signs out @smoke', async ({ page, loginPage, passList, createAccount }) => {
    const account = await createAccount();
    await loginPage.open();
    await loginPage.signIn(account.username, account.password);
    await expect(passList.heading).toBeVisible();
    await expect(page.getByText(account.name)).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByText('You have been signed out.')).toBeVisible();
    await passList.open();
    await expect(loginPage.submit).toBeVisible();
  });

  test('a wrong password shows an error', async ({ loginPage, createAccount }) => {
    const account = await createAccount();
    await loginPage.open();
    await loginPage.signIn(account.username, 'wrong');
    await expect(loginPage.error).toHaveText('The username or password is wrong.');
  });

  test('a demo button fills in the form', async ({ page, loginPage }) => {
    await loginPage.open();
    await page.getByRole('button', { name: 'Use agent' }).click();
    await expect(loginPage.username).toHaveValue('agent');
    await expect(loginPage.password).toHaveValue('demo-pass');
  });
});

test.describe('Idle sign-out', () => {
  // The fake clock lets these tests skip 12 minutes in an instant.
  test.beforeEach(async ({ page, signIn, passList, createAccount }) => {
    await page.clock.install();
    await signIn(await createAccount());
    await passList.open();
    await expect(passList.heading).toBeVisible();
    await page.clock.fastForward('10:00');
    await expect(page.getByRole('dialog', { name: 'Are you still there?' })).toBeVisible();
  });

  test('signs the user out when they do not answer', async ({ page }) => {
    await page.clock.fastForward('02:00');
    await expect(page.getByText('You have been signed out.')).toBeVisible();
  });

  test('keeps the user signed in when they answer', async ({ page, passList }) => {
    await page.getByRole('button', { name: 'Stay signed in' }).click();
    await page.clock.fastForward('02:00');
    await expect(passList.heading).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});
