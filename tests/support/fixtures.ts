// Fixtures give each test what it asks for by name, and clean up afterwards.
import { expect, type Page } from '@playwright/test';
import { test as base } from 'playwright-bdd';
import { ApplicationPage } from '../pages/application-page';
import { LoginPage } from '../pages/login-page';
import { NewPassPage } from '../pages/new-pass-page';
import { PassListPage } from '../pages/pass-list-page';
import { PassPage } from '../pages/pass-page';
import { ApiClient } from './api-client';
import type { Account, AccountOptions } from './data';
import { Database } from './database';

interface TestFixtures {
  /** Creates a brand new account, so no two tests ever share data. */
  createAccount: (options?: AccountOptions) => Promise<Account>;
  /** Signs the browser in through the API, which is faster than the login form. */
  signIn: (account: Account) => Promise<void>;
  /** Returns an API client signed in as the given account. */
  apiAs: (account: Account) => Promise<ApiClient>;
  /** An API client for a new port officer. */
  officerApi: ApiClient;
  /** A second browser window, signed in as a new port officer. */
  officerPage: Page;
  loginPage: LoginPage;
  passList: PassListPage;
  passPage: PassPage;
  newPass: NewPassPage;
  applicationPage: ApplicationPage;
}

interface WorkerFixtures {
  db: Database;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  createAccount: async ({ request }, use) => {
    await use(async (options = {}) => {
      const response = await request.post('/api/test/accounts', { data: options });
      await expect(response).toBeOK();
      return (await response.json()) as Account;
    });
  },

  signIn: async ({ page }, use) => {
    await use((account) => signInPage(page, account));
  },

  apiAs: async ({ playwright, baseURL }, use) => {
    const contexts: { dispose: () => Promise<void> }[] = [];
    await use(async ({ username, password }) => {
      const context = await playwright.request.newContext({ baseURL });
      contexts.push(context);
      await expect(await context.post('/api/login', { data: { username, password } })).toBeOK();
      return new ApiClient(context);
    });
    await Promise.all(contexts.map((context) => context.dispose()));
  },

  officerApi: async ({ createAccount, apiAs }, use) => {
    await use(await apiAs(await createAccount({ role: 'officer' })));
  },

  officerPage: async ({ browser, createAccount }, use) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signInPage(page, await createAccount({ role: 'officer' }));
    await use(page);
    await context.close();
  },

  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  passList: async ({ page }, use) => use(new PassListPage(page)),
  passPage: async ({ page }, use) => use(new PassPage(page)),
  newPass: async ({ page }, use) => use(new NewPassPage(page)),
  applicationPage: async ({ page }, use) => use(new ApplicationPage(page)),

  db: [
    // Playwright needs the empty braces to know this fixture uses no others.
    async ({}, use) => {
      const db = new Database();
      await use(db);
      db.close();
    },
    { scope: 'worker' },
  ],
});

async function signInPage(page: Page, { username, password }: Account) {
  // page.request shares cookies with the page, so the browser is signed in too.
  await expect(await page.request.post('/api/login', { data: { username, password } })).toBeOK();
}

export { expect };
