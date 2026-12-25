import { CARDS } from '../support/data';
import { expect, test } from '../support/fixtures';

// Each test starts from an application made through the API, so it only clicks through the part it checks.
test.describe('After an application is submitted', () => {
  test('a declined card can be followed by another card', async ({ createAccount, signIn, apiAs, applicationPage }) => {
    const account = await createAccount();
    const { id } = await (await apiAs(account)).apply();
    await signIn(account);
    await applicationPage.open(id);

    await applicationPage.pay(CARDS.declined);
    await expect(applicationPage.gatewayError).toHaveText('The card was declined. Try another card.');
    await applicationPage.pay(CARDS.accepted);
    await expect(applicationPage.status).toHaveText('In review');
    await expect(applicationPage.notice).toHaveText('Payment received. A port officer will review the application.');
  });

  test('the pay button is disabled while a payment is processing', async ({ page, createAccount, signIn, apiAs, applicationPage }) => {
    const account = await createAccount();
    const { id } = await (await apiAs(account)).apply();
    await signIn(account);

    // Hold the request open until the test has looked at the button.
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/pay', async (route) => {
      await held;
      await route.continue();
    });

    await applicationPage.open(id);
    await applicationPage.pay(CARDS.accepted);
    await expect(applicationPage.gateway.getByRole('button', { name: 'Processing…' })).toBeDisabled();
    release();
    await expect(applicationPage.status).toHaveText('In review');
  });

  test('an unpaid application can be withdrawn', async ({ createAccount, signIn, apiAs, applicationPage }) => {
    const account = await createAccount();
    const { id } = await (await apiAs(account)).apply();
    await signIn(account);
    await applicationPage.open(id);
    await applicationPage.withdraw();
    await expect(applicationPage.status).toHaveText('Withdrawn');
  });

  test('a returned application goes back to review after a reply', async ({
    page, createAccount, signIn, apiAs, officerApi, applicationPage,
  }) => {
    const account = await createAccount();
    const { id } = await (await apiAs(account)).applyAndPay();
    await officerApi.decide(id, 'return', 'Please confirm the start date.');

    await signIn(account);
    await applicationPage.open(id);
    await expect(applicationPage.status).toHaveText('Returned to you');
    await applicationPage.reply('She starts on Monday.');
    await expect(applicationPage.status).toHaveText('In review');

    // An ARIA snapshot checks the structure and text of a whole region at once.
    await expect(page.getByRole('list', { name: 'History' })).toMatchAriaSnapshot(`
      - list "History":
        - listitem:
          - strong: Submitted
          - text: by ${account.name}
        - listitem:
          - strong: Paid
          - text: by ${account.name}
        - listitem:
          - strong: Returned
          - text: /by Test officer/
          - paragraph: Please confirm the start date.
        - listitem:
          - strong: Resubmitted
          - text: by ${account.name}
          - paragraph: She starts on Monday.
    `);
  });

  test('a rejected application shows the refund', async ({ createAccount, signIn, apiAs, officerApi, applicationPage }) => {
    const account = await createAccount();
    const { id } = await (await apiAs(account)).applyAndPay();
    await officerApi.decide(id, 'reject', 'Photo is not clear.');

    await signIn(account);
    await applicationPage.open(id);
    await expect(applicationPage.status).toHaveText('Rejected');
    await expect(applicationPage.payments.getByRole('listitem')).toHaveText([
      'Paid 120 credits, card ending 4242', 'Refunded 120 credits, card ending 4242',
    ]);
  });
});
