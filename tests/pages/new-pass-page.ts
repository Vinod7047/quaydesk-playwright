import type { Locator, Page } from '@playwright/test';
import type { Applicant, UploadFile } from '../support/data';

export class NewPassPage {
  readonly photo: Locator;
  readonly medical: Locator;
  readonly urgent: Locator;
  readonly feeTotal: Locator;

  constructor(private readonly page: Page) {
    this.photo = page.getByLabel('Photo');
    this.medical = page.getByLabel('Medical certificate');
    this.urgent = page.getByLabel('Urgent processing');
    this.feeTotal = page.getByTestId('fee-total');
  }

  async open() {
    await this.page.goto('/#/passes/new');
  }

  step(name: 'Pass holder' | 'Documents' | 'Fees and review') {
    return this.page.getByRole('heading', { name, level: 2 });
  }

  async fillHolder(applicant: Partial<Applicant>) {
    const { holderName, documentNo, birthDate, email, zone, months } = applicant;
    if (holderName !== undefined) await this.page.getByLabel('Full name').fill(holderName);
    if (documentNo !== undefined) await this.page.getByLabel('Identity document number').fill(documentNo);
    if (birthDate !== undefined) await this.page.getByLabel('Date of birth').fill(birthDate);
    if (email !== undefined) await this.page.getByLabel('Email').fill(email);
    if (zone !== undefined) await this.page.getByLabel('Zone').selectOption(zone);
    if (months !== undefined) await this.page.getByLabel('Length').selectOption(String(months));
  }

  async attach({ photo, medical }: { photo?: UploadFile; medical?: UploadFile }) {
    if (photo) await this.photo.setInputFiles(photo);
    if (medical) await this.medical.setInputFiles(medical);
  }

  async continue() {
    await this.page.getByRole('button', { name: 'Continue' }).click();
  }

  async back() {
    await this.page.getByRole('button', { name: 'Back' }).click();
  }

  async submit() {
    await this.page.getByRole('button', { name: 'Submit application' }).click();
  }

  /** Goes through every step with valid answers. */
  async complete(applicant: Applicant, documents: { photo: UploadFile; medical?: UploadFile }) {
    await this.open();
    await this.fillHolder(applicant);
    await this.continue();
    await this.attach(documents);
    await this.continue();
    await this.submit();
  }
}
