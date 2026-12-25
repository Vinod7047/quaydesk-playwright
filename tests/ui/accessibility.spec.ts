import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '../support/fixtures';

// axe finds problems such as poor contrast, missing labels and wrong ARIA roles.
test.describe('Accessibility', () => {
  test('the sign-in page has no axe violations', async ({ page, loginPage }) => {
    await loginPage.open();
    await expect(loginPage.submit).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test('the main pages have no axe violations', async ({ page, createAccount, signIn, apiAs }) => {
    const account = await createAccount({ passes: [
      { holderName: 'Anna Active', expiresInDays: 20 }, { holderName: 'Eli Expired', expiresInDays: -3 }, { holderName: 'Hana Held', status: 'on_hold' },
    ] });
    const { id } = await (await apiAs(account)).apply();
    await signIn(account);

    const pages = {
      Passes: '/#/passes',
      'Anna Active': `/#/passes/${account.passes[0].id}`,
      'Renew pass': `/#/passes/${account.passes[0].id}/renew`,
      'Apply for a new pass': '/#/passes/new',
      Applications: '/#/applications',
      'Application QA-': `/#/applications/${id}`,
    };
    for (const [heading, path] of Object.entries(pages)) {
      await test.step(heading, async () => {
        await page.goto(path);
        await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect.soft(violations, `axe violations on ${path}`).toEqual([]);
      });
    }
  });

  test('the sign-in form works with the keyboard alone', async ({ page, loginPage, passList, createAccount }) => {
    const account = await createAccount();
    await loginPage.open();
    await loginPage.username.focus();
    await page.keyboard.type(account.username);
    await page.keyboard.press('Tab');
    await page.keyboard.type(account.password);
    await page.keyboard.press('Enter');
    await expect(passList.heading).toBeVisible();
  });
});
