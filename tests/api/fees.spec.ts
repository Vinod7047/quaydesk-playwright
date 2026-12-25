import { readCsv } from '../support/csv';
import { expect, test } from '../support/fixtures';

// The expected fees live in a spreadsheet-style file, so people who do not code can review them.
const newPassFees = readCsv('new-pass-fees.csv');

const lateFees = [
  { expiresInDays: 0, total: 120, why: 'no late fee on the expiry day' },
  { expiresInDays: -1, total: 130, why: '10 for one day late' },
  { expiresInDays: -20, total: 320, why: '200 at the cap' },
  { expiresInDays: -90, total: 320, why: 'never more than 200' },
];

test.describe('Fees', () => {
  for (const { zone, months, urgent, total } of newPassFees) {
    test(`new ${zone} pass, ${months} months, urgent ${urgent}: ${total}`, async ({ createAccount, apiAs }) => {
      const api = await apiAs(await createAccount());
      const response = await api.post('/quote', { service: 'new', zone, months: Number(months), urgent: urgent === 'yes' });
      expect(await response.json()).toMatchObject({ total: Number(total) });
    });
  }

  for (const { expiresInDays, total, why } of lateFees) {
    test(`renewal ${-expiresInDays} days after expiry: ${why}`, async ({ createAccount, apiAs }) => {
      const account = await createAccount({ passes: [{ holderName: 'Lena Holt', expiresInDays }] });
      const api = await apiAs(account);
      const response = await api.post('/quote', { service: 'renew', passId: account.passes[0].id, months: 12 });
      expect(await response.json()).toMatchObject({ total });
    });
  }

  test('an agent pays a service charge', async ({ createAccount, apiAs }) => {
    const api = await apiAs(await createAccount({ role: 'agent' }));
    const response = await api.post('/quote', { service: 'new', zone: 'general', months: 12 });
    expect(await response.json()).toEqual({
      lines: [{ label: 'Pass fee (12 months)', amount: 120 }, { label: 'Agent service charge', amount: 25 }],
      total: 145,
    });
  });
});
