import { CARDS, dateFromToday } from '../support/data';
import { expect, test } from '../support/fixtures';

// These tests act through the API, then use SQL to check what was really saved.
test.describe('Application lifecycle', () => {
  test('approving a new application saves a pass @smoke', async ({ createAccount, apiAs, officerApi, db }) => {
    const account = await createAccount();
    const { id } = await (await apiAs(account)).applyAndPay();
    const approved = await officerApi.decide(id, 'approve');

    expect(approved.status).toBe('approved');
    expect(db.rows('SELECT holder_name, document_no, status, issued_on FROM passes WHERE org_id = ?', account.orgs[0].id)).toEqual([
      { holder_name: 'Priya Sandell', document_no: 'PS123456', status: 'active', issued_on: dateFromToday({}) },
    ]);
  });

  test('rejecting a paid application refunds the full amount', async ({ createAccount, apiAs, officerApi, db }) => {
    const account = await createAccount();
    const { id } = await (await apiAs(account)).applyAndPay();
    await officerApi.decide(id, 'reject', 'Photo is not clear.');

    expect(db.rows('SELECT kind, amount, card_last4 FROM payments WHERE application_id = ? ORDER BY id', id)).toEqual([
      { kind: 'charge', amount: 120, card_last4: '4242' },
      { kind: 'refund', amount: 120, card_last4: '4242' },
    ]);
    expect(db.rows('SELECT id FROM passes WHERE org_id = ?', account.orgs[0].id)).toEqual([]);
  });

  test('an early renewal keeps the remaining days', async ({ createAccount, apiAs, officerApi, db }) => {
    const account = await createAccount({ passes: [{ holderName: 'Lena Holt', expiresInDays: 30 }] });
    const passId = account.passes[0].id;
    const [before] = db.rows<{ expires_on: string }>('SELECT expires_on FROM passes WHERE id = ?', passId);
    const { id } = await (await apiAs(account)).applyAndPay({ service: 'renew', passId, months: 12 });
    await officerApi.decide(id, 'approve');

    const [after] = db.rows<{ expires_on: string }>('SELECT expires_on FROM passes WHERE id = ?', passId);
    expect(Number(after.expires_on.slice(0, 4))).toBe(Number(before.expires_on.slice(0, 4)) + 1);
    expect(after.expires_on.slice(5, 7)).toBe(before.expires_on.slice(5, 7));
  });

  test('an application cannot be paid twice', async ({ createAccount, apiAs, db }) => {
    const api = await apiAs(await createAccount());
    const { id } = await api.applyAndPay();
    const second = await api.post(`/applications/${id}/pay`, { card: CARDS.accepted });

    expect(second.status()).toBe(409);
    expect(db.rows('SELECT id FROM payments WHERE application_id = ?', id)).toHaveLength(1);
  });

  test('a declined card changes nothing', async ({ createAccount, apiAs, db }) => {
    const api = await apiAs(await createAccount());
    const { id } = await api.apply();
    const response = await api.post(`/applications/${id}/pay`, { card: CARDS.declined });

    expect(response.status()).toBe(402);
    expect(db.rows('SELECT status FROM applications WHERE id = ?', id)).toEqual([{ status: 'awaiting_payment' }]);
  });

  test('an officer must give a reason to reject', async ({ createAccount, apiAs, officerApi }) => {
    const { id } = await (await apiAs(await createAccount())).applyAndPay();
    const response = await officerApi.post(`/applications/${id}/decision`, { decision: 'reject', note: '  ' });
    expect(response.status()).toBe(422);
  });

  test('a pass outside the renewal window cannot be renewed', async ({ createAccount, apiAs }) => {
    const account = await createAccount({ passes: [
      { holderName: 'Just Inside', expiresInDays: 60 }, { holderName: 'Just Outside', expiresInDays: 61 },
    ] });
    const api = await apiAs(account);
    const renew = (index: number) => api.post('/applications', { service: 'renew', passId: account.passes[index].id, months: 12 });

    expect((await renew(0)).status()).toBe(201);
    expect((await renew(1)).status()).toBe(409);
  });
});
