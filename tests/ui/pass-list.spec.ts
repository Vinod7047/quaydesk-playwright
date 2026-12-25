import { readFile } from 'node:fs/promises';
import { expect, test } from '../support/fixtures';

test.describe('Pass list', () => {
  test('filters by status and by name', async ({ createAccount, signIn, passList }) => {
    await signIn(await createAccount({ passes: [
      { holderName: 'Anna Active' }, { holderName: 'Adam Active' },
      { holderName: 'Eli Expired', expiresInDays: -3 },
      { holderName: 'Hana Held', status: 'on_hold' },
    ] }));
    await passList.open();
    await expect(passList.count).toHaveText('4 passes');

    await passList.search({ status: 'Expired' });
    await expect(passList.rows).toHaveCount(1);
    await expect(passList.row('Eli Expired').getByTestId('status')).toHaveText('Expired');

    await passList.search({ text: 'anna' });
    await expect(passList.count).toHaveText('1 pass');
    await expect(passList.row('Anna Active')).toBeVisible();
  });

  test('keeps the filter after a page reload', async ({ page, createAccount, signIn, passList }) => {
    await signIn(await createAccount({ passes: [{ holderName: 'Anna Active' }, { holderName: 'Eli Expired', expiresInDays: -3 }] }));
    await passList.open();
    await passList.search({ status: 'Expired' });
    await expect(passList.count).toHaveText('1 pass');
    await page.reload();
    await expect(passList.count).toHaveText('1 pass');
  });

  test('shows ten passes per page', async ({ createAccount, signIn, passList }) => {
    const passes = Array.from({ length: 12 }, (_, i) => ({ holderName: `Holder ${String.fromCharCode(65 + i)}` }));
    await signIn(await createAccount({ passes }));
    await passList.open();
    await expect(passList.rows).toHaveCount(10);

    await passList.pager.getByRole('button', { name: 'Next' }).click();
    await expect(passList.pager).toContainText('Page 2 of 2');
    await expect(passList.rows).toHaveCount(2);
    await expect(passList.pager.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  test('downloads the filtered list as CSV', async ({ page, createAccount, signIn, passList }) => {
    const account = await createAccount({ passes: [{ holderName: 'Anna Active' }, { holderName: 'Eli Expired', expiresInDays: -3 }] });
    await signIn(account);
    await passList.open();
    await passList.search({ status: 'Expired' });
    await expect(passList.count).toHaveText('1 pass');

    const downloading = page.waitForEvent('download'); // Start waiting before the click.
    await page.getByRole('link', { name: 'Download CSV' }).click();
    const download = await downloading;

    expect(download.suggestedFilename()).toBe('passes.csv');
    const lines = (await readFile(await download.path(), 'utf8')).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(`"${account.passes[1].number}","Eli Expired","general","expired"`);
  });

  test('an agent switches between the employers they act for', async ({ createAccount, signIn, passList }) => {
    const agent = await createAccount({ role: 'agent', orgCount: 2, passes: [
      { holderName: 'First Employee', orgIndex: 0 }, { holderName: 'Second Employee', orgIndex: 1 },
    ] });
    await signIn(agent);
    await passList.open();
    await expect(passList.row('First Employee')).toBeVisible();

    await passList.actFor(agent.orgs[1].name);
    await expect(passList.row('Second Employee')).toBeVisible();
    await expect(passList.row('First Employee')).toBeHidden();
  });
});

test.describe('Pass list when the server misbehaves', () => {
  // page.route replaces the real answer, so rare failures are easy to test.
  test('shows an error and recovers with "Try again"', async ({ page, createAccount, signIn, passList }) => {
    await signIn(await createAccount({ passes: [{ holderName: 'Anna Active' }] }));
    await page.route('**/api/passes?*', (route) => route.fulfill({ status: 500, json: { message: 'Something went wrong.' } }));
    await passList.open();
    await expect(page.getByRole('alert')).toHaveText('Something went wrong.');

    await page.unroute('**/api/passes?*');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(passList.row('Anna Active')).toBeVisible();
  });

  test('shows holder names as plain text, never as HTML', async ({ page, createAccount, signIn, passList }) => {
    await signIn(await createAccount({ passes: [{ holderName: '<img src=x alt="injected">' }] }));
    await passList.open();
    await expect(passList.row('<img src=x')).toBeVisible();
    await expect(page.getByRole('img')).toHaveCount(0);
  });
});
