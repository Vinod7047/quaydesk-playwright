import type { Locator, Page } from '@playwright/test';

export class PassListPage {
  readonly heading: Locator;
  readonly count: Locator;
  readonly rows: Locator;
  readonly pager: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Passes', level: 1 });
    this.count = page.getByTestId('result-count');
    this.rows = page.getByRole('row').filter({ has: page.getByRole('cell') });
    this.pager = page.getByRole('navigation', { name: 'Pages' });
  }

  async open() {
    await this.page.goto('/#/passes');
  }

  row(holderName: string) {
    return this.rows.filter({ hasText: holderName });
  }

  async search({ text = '', status = 'All statuses' }) {
    await this.page.getByLabel('Name or pass number').fill(text);
    await this.page.getByLabel('Status').selectOption(status);
    await this.page.getByRole('button', { name: 'Search' }).click();
  }

  async actFor(orgName: string) {
    await this.page.getByLabel('Acting for').selectOption(orgName);
  }
}
