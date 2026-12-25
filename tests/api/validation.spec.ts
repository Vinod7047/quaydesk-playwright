import { dateFromToday, newPassBody } from '../support/data';
import { expect, test } from '../support/fixtures';

const photo = { name: 'photo.png', type: 'image/png', size: 200 };

// Data-driven: each row becomes its own test in the report.
const invalid = [
  { title: 'a name with digits', change: { holderName: 'R2D2' }, field: 'holderName' },
  { title: 'a document number in the wrong format', change: { documentNo: 'ab123' }, field: 'documentNo' },
  { title: 'a date that does not exist', change: { birthDate: '2001-02-31' }, field: 'birthDate' },
  { title: 'a holder one day under 18', change: { birthDate: dateFromToday({ years: -18, days: 1 }) }, field: 'birthDate' },
  { title: 'an email without a domain', change: { email: 'priya@' }, field: 'email' },
  { title: 'an unknown zone', change: { zone: 'vip' }, field: 'zone' },
  { title: 'an unsupported length', change: { months: 6 }, field: 'months' },
  { title: 'a missing photo', change: { documents: {} }, field: 'photo' },
  { title: 'a photo over 1 MB', change: { documents: { photo: { ...photo, size: 1024 * 1024 + 1 } } }, field: 'photo' },
  { title: 'a restricted pass without a medical certificate', change: { zone: 'restricted' }, field: 'medical' },
];

test.describe('Application validation', () => {
  for (const { title, change, field } of invalid) {
    test(`refuses ${title}`, async ({ createAccount, apiAs }) => {
      const api = await apiAs(await createAccount());
      const response = await api.post('/applications', newPassBody(change));

      expect(response.status()).toBe(422);
      const { fields } = (await response.json()) as { fields: Record<string, string> };
      expect(Object.keys(fields)).toEqual([field]);
    });
  }

  test('accepts limits: exactly 18 years old and exactly 1 MB', async ({ createAccount, apiAs }) => {
    const api = await apiAs(await createAccount());
    const response = await api.post('/applications', newPassBody({
      birthDate: dateFromToday({ years: -18 }),
      documents: { photo: { ...photo, size: 1024 * 1024 } },
    }));
    expect(response.status()).toBe(201);
  });

  test('refuses a second application for the same person', async ({ createAccount, apiAs }) => {
    const api = await apiAs(await createAccount());
    await api.apply();
    expect((await api.post('/applications', newPassBody())).status()).toBe(409);
  });

  test('answers broken JSON with a clear 400', async ({ request }) => {
    const response = await request.post('/api/login', {
      headers: { 'Content-Type': 'application/json' },
      data: Buffer.from('{not json'),
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ message: 'The request is not valid.' });
  });
});
