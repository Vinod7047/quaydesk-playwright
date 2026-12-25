import type { FrameLocator, Locator, Page } from '@playwright/test';

/** One application, as seen by an applicant or by an officer. */
export class ApplicationPage {
  readonly heading: Locator;
  readonly status: Locator;
  readonly history: Locator;
  readonly payments: Locator;
  readonly passLink: Locator;
  readonly notice: Locator;

  // The card form sits in an iframe. A frame locator reaches inside it.
  readonly gateway: FrameLocator;
  readonly gatewayError: Locator;
  readonly payButton: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: /^Application QA-\d+$/ });
    this.status = page.getByTestId('status');
    this.history = page.getByRole('list', { name: 'History' });
    this.payments = page.getByRole('list', { name: 'Payments' });
    this.passLink = page.getByRole('link', { name: 'View pass' });
    this.notice = page.getByRole('status');
    this.gateway = page.frameLocator('iframe[title="Card payment"]');
    this.gatewayError = this.gateway.getByRole('alert');
    this.payButton = this.gateway.getByRole('button', { name: /^Pay/ });
  }

  async open(id: number) {
    await this.page.goto(`/#/applications/${id}`);
  }

  async reload() {
    await this.page.reload();
  }

  async openFromQueue(reference: string) {
    await this.page.goto('/#/review');
    await this.page.getByRole('link', { name: reference }).click();
  }

  async pay(card: string) {
    await this.gateway.getByLabel('Card number').fill(card);
    await this.payButton.click();
  }

  async withdraw() {
    await this.page.getByRole('button', { name: 'Withdraw application' }).click();
  }

  async reply(note: string) {
    await this.page.getByLabel('Your reply').fill(note);
    await this.page.getByRole('button', { name: 'Send back to officer' }).click();
  }

  async decide(decision: 'Approve' | 'Return for information' | 'Reject', note = '') {
    await this.page.getByLabel('Note to applicant').fill(note);
    await this.page.getByRole('button', { name: decision }).click();
  }
}
