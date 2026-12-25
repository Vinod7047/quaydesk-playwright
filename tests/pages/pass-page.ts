import type { Locator, Page } from '@playwright/test';

export class PassPage {
  readonly status: Locator;
  readonly renewLink: Locator;
  readonly cancelLink: Locator;
  readonly certificateLink: Locator;
  readonly feeTotal: Locator;

  constructor(private readonly page: Page) {
    this.status = page.getByTestId('status');
    this.renewLink = page.getByRole('link', { name: 'Renew' });
    this.cancelLink = page.getByRole('link', { name: 'Cancel pass' });
    this.certificateLink = page.getByRole('link', { name: 'Download certificate' });
    this.feeTotal = page.getByTestId('fee-total');
  }

  async open(id: number) {
    await this.page.goto(`/#/passes/${id}`);
  }

  async hold(reason: string) {
    await this.page.getByRole('textbox', { name: 'Reason' }).fill(reason);
    await this.page.getByRole('button', { name: 'Place on hold' }).click();
  }

  async releaseHold() {
    await this.page.getByRole('button', { name: 'Release hold' }).click();
  }

  async renew({ months = 12, urgent = false } = {}) {
    await this.renewLink.click();
    await this.page.getByLabel('Length').selectOption(`${months} months`);
    await this.page.getByLabel('Urgent processing').setChecked(urgent);
  }

  async submitRenewal() {
    await this.page.getByRole('button', { name: 'Submit renewal' }).click();
  }

  async cancel(reason: string) {
    await this.cancelLink.click();
    // The previous page also has a "Reason" text box, so ask for the drop-down list by its role.
    await this.page.getByRole('combobox', { name: 'Reason' }).selectOption(reason);
    await this.page.getByRole('button', { name: 'Submit cancellation' }).click();
  }
}
