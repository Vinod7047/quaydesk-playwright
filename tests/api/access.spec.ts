import { newPassBody } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('Who can do what', () => {
  test('a visitor who is not signed in gets 401', async ({ request }) => {
    const response = await request.get('/api/passes');
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ message: 'Sign in to continue.' });
  });

  test('a session cookie that was tampered with is refused', async ({ request }) => {
    const forged = Buffer.from(JSON.stringify({ userId: 'demo-officer', until: Date.now() + 60_000 })).toString('base64url');
    const response = await request.get('/api/me', { headers: { Cookie: `quaydesk_session=${forged}.bad-signature` } });
    expect(response.status()).toBe(401);
  });

  test("a company cannot see another company's records", async ({ createAccount, apiAs }) => {
    const owner = await createAccount({ passes: [{ holderName: 'Private Person' }] });
    const application = await (await apiAs(owner)).apply();
    const outsider = await apiAs(await createAccount());

    expect((await outsider.get(`/passes/${owner.passes[0].id}`)).status()).toBe(404);
    expect((await outsider.get(`/applications/${application.id}`)).status()).toBe(404);
    expect((await outsider.get(`/passes?orgId=${owner.orgs[0].id}`)).status()).toBe(403);
    expect((await outsider.post(`/passes/${owner.passes[0].id}/hold`, { reason: 'Not mine' })).status()).toBe(404);
  });

  test('an applicant cannot approve an application', async ({ createAccount, apiAs }) => {
    const company = await apiAs(await createAccount());
    const { id } = await company.applyAndPay();
    expect((await company.post(`/applications/${id}/decision`, { decision: 'approve' })).status()).toBe(403);
  });

  test('an officer cannot submit an application', async ({ officerApi }) => {
    expect((await officerApi.post('/applications', newPassBody())).status()).toBe(403);
  });

  test('an individual can only apply for themselves', async ({ createAccount, apiAs }) => {
    const api = await apiAs(await createAccount({ role: 'individual' }));
    const response = await api.post('/applications', newPassBody({ holderName: 'Someone Else' }));
    expect(response.status()).toBe(422);
    expect(await response.json()).toMatchObject({ fields: { holderName: 'You can only apply for yourself.' } });
  });
});
