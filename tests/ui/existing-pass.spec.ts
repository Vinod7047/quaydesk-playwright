import { readFile } from 'node:fs/promises';
import { expect, test } from '../support/fixtures';

test.describe('Managing an existing pass', () => {
  test('a late renewal adds the late fee @smoke', async ({ createAccount, signIn, passPage, applicationPage }) => {
    const account = await createAccount({ passes: [{ holderName: 'Lena Holt', expiresInDays: -5 }] });
    await signIn(account);
    await passPage.open(account.passes[0].id);
    await passPage.renew({ months: 24, urgent: true });
    await expect(passPage.feeTotal).toHaveText('320 credits'); // 220 + 50 urgent + 50 late
    await passPage.submitRenewal();
    await expect(applicationPage.status).toHaveText('Awaiting payment');
  });

  test('a pass that expires later explains why it cannot be renewed', async ({ page, createAccount, signIn, passPage }) => {
    const account = await createAccount({ passes: [{ holderName: 'Lena Holt', expiresInDays: 200 }] });
    await signIn(account);
    await passPage.open(account.passes[0].id);
    await expect(page.getByText('Renewal opens 60 days before the expiry date.')).toBeVisible();
    await expect(passPage.renewLink).toBeHidden();
  });

  test('an approved cancellation ends the pass', async ({ createAccount, signIn, officerApi, passPage, applicationPage, page }) => {
    const account = await createAccount({ passes: [{ holderName: 'Lena Holt' }] });
    await signIn(account);
    await passPage.open(account.passes[0].id);
    await passPage.cancel('Left the company');
    await expect(applicationPage.status).toHaveText('In review'); // Cancelling is free, so there is no payment step.

    await officerApi.decide(Number(page.url().split('/').pop()), 'approve');
    await passPage.open(account.passes[0].id);
    await expect(passPage.status).toHaveText('Cancelled');
    await expect(passPage.cancelLink).toBeHidden();
  });

  test('a hold can be placed and released', async ({ createAccount, signIn, passPage, db }) => {
    const account = await createAccount({ passes: [{ holderName: 'Lena Holt' }] });
    const { id } = account.passes[0];
    await signIn(account);
    await passPage.open(id);
    await passPage.hold('Extended leave');
    await expect(passPage.status).toHaveText('On hold');
    await expect(passPage.certificateLink).toBeHidden();
    expect(db.rows('SELECT status, hold_reason FROM passes WHERE id = ?', id)).toEqual([{ status: 'on_hold', hold_reason: 'Extended leave' }]);

    await passPage.releaseHold();
    await expect(passPage.status).toHaveText('Active');
  });

  test('an open application blocks other changes', async ({ createAccount, signIn, apiAs, passPage, page }) => {
    const account = await createAccount({ passes: [{ holderName: 'Lena Holt', expiresInDays: 10 }] });
    const { id } = account.passes[0];
    const application = await (await apiAs(account)).apply({ service: 'renew', passId: id, months: 12 });
    await signIn(account);
    await passPage.open(id);
    await expect(page.getByRole('link', { name: application.reference })).toBeVisible();
    await expect(passPage.renewLink).toBeHidden();
    await expect(passPage.cancelLink).toBeHidden();
  });

  test('the certificate downloads as a PDF with the right details', async ({ page, createAccount, signIn, passPage }) => {
    const account = await createAccount({ passes: [{ holderName: 'Lena Holt', zone: 'restricted' }] });
    const pass = account.passes[0];
    await signIn(account);
    await passPage.open(pass.id);

    const downloading = page.waitForEvent('download');
    await passPage.certificateLink.click();
    const download = await downloading;

    expect(download.suggestedFilename()).toBe(`${pass.number}.pdf`);
    const pdf = await readFile(await download.path(), 'latin1');
    expect(pdf).toMatch(/^%PDF-/);
    expect(pdf).toContain('Holder: Lena Holt');
    expect(pdf).toContain('Zone: restricted');
  });
});
