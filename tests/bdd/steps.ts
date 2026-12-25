import { createBdd } from 'playwright-bdd';
import { CARDS, type Account, type Role } from '../support/data';
import { expect, test as base } from '../support/fixtures';

// Data that one step saves for a later step. Every scenario gets its own copy.
interface Scenario {
  account?: Account;
}

export const test = base.extend<{ scenario: Scenario }>({
  // Playwright needs the empty braces to know this fixture uses no others.
  scenario: async ({}, use) => use({}),
});

const { Given, When, Then } = createBdd(test);

const passId = ({ account }: Scenario) => account!.passes[0].id;

Given(/^I am signed in as an? (company|agent|individual) with a pass that expires in (-?\d+) days$/,
  async ({ createAccount, signIn, passPage, scenario }, role: Role, days: string) => {
    scenario.account = await createAccount({ role, passes: [{ holderName: 'Lena Holt', expiresInDays: Number(days) }] });
    await signIn(scenario.account);
    await passPage.open(passId(scenario));
  });

When('I ask to renew the pass for {int} months', async ({ passPage }, months: number) => {
  await passPage.renew({ months });
});

When('I ask to cancel the pass because {string}', async ({ passPage, applicationPage }, reason: string) => {
  await passPage.cancel(reason);
  await expect(applicationPage.status).toHaveText('In review');
});

When('I submit and pay for the renewal', async ({ passPage, applicationPage }) => {
  await passPage.submitRenewal();
  await applicationPage.pay(CARDS.accepted);
  await expect(applicationPage.status).toHaveText('In review');
});

When('an officer approves the application', async ({ page, officerApi }) => {
  await officerApi.decide(Number(page.url().split('/').pop()), 'approve');
});

Then('the total fee is {int} credits', async ({ passPage }, fee: number) => {
  await expect(passPage.feeTotal).toHaveText(`${fee} credits`);
});

Then('the pass status is {string}', async ({ passPage, scenario }, status: string) => {
  await passPage.open(passId(scenario));
  await expect(passPage.status).toHaveText(status);
});
