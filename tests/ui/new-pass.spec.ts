import { ApplicationPage } from '../pages/application-page';
import { anApplicant, CARDS, file } from '../support/data';
import { expect, test } from '../support/fixtures';

test.describe('Applying for a new pass', () => {
  test('a company applies, pays and gets an approved pass @smoke', async ({
    createAccount, signIn, newPass, applicationPage, passPage, officerPage,
  }) => {
    await signIn(await createAccount());

    await test.step('The company fills in and submits the form', async () => {
      await newPass.complete(anApplicant({ zone: 'restricted' }), {
        photo: file('photo.png'), medical: file('medical.pdf', 'application/pdf'),
      });
      await expect(applicationPage.status).toHaveText('Awaiting payment');
    });

    await test.step('The company pays inside the card iframe', async () => {
      await applicationPage.pay(CARDS.accepted);
      await expect(applicationPage.status).toHaveText('In review');
      await expect(applicationPage.payments).toContainText('Paid 200 credits, card ending 4242');
    });

    await test.step('An officer approves it in a second browser window', async () => {
      const reference = (await applicationPage.heading.innerText()).replace('Application ', '');
      const officerView = new ApplicationPage(officerPage);
      await officerView.openFromQueue(reference);
      await officerView.decide('Approve');
      await expect(officerView.status).toHaveText('Approved');
    });

    await test.step('The company sees the active pass', async () => {
      await applicationPage.reload();
      await applicationPage.passLink.click();
      await expect(passPage.status).toHaveText('Active');
    });
  });

  test('shows a message beside each field that is wrong', async ({ page, createAccount, signIn, newPass }) => {
    await signIn(await createAccount());
    await newPass.open();
    await newPass.fillHolder({ documentNo: 'wrong', email: 'nope' });
    await newPass.continue();

    // toHaveAccessibleDescription checks what a screen reader announces for the field.
    await expect(page.getByLabel('Full name')).toHaveAccessibleDescription('Enter the full name using letters only.');
    await expect(page.getByLabel('Full name')).toBeFocused();
    await expect(page.getByLabel('Identity document number')).toHaveAccessibleDescription(/2 capital letters followed by 6 digits/);
    await expect(page.getByLabel('Email')).toHaveAccessibleDescription('Enter a valid email address.');
    await expect(newPass.step('Pass holder')).toBeVisible();
  });

  test('refuses a file of the wrong type or size', async ({ createAccount, signIn, newPass }) => {
    await signIn(await createAccount());
    await newPass.open();
    await newPass.fillHolder(anApplicant());
    await newPass.continue();

    await newPass.attach({ photo: file('notes.txt', 'text/plain') });
    await newPass.continue();
    await expect(newPass.photo).toHaveAccessibleDescription(/Use a PDF, PNG or JPEG file\./);

    await newPass.attach({ photo: file('huge.png', 'image/png', 1024 * 1024 + 1) });
    await newPass.continue();
    await expect(newPass.photo).toHaveAccessibleDescription(/must be 1 MB or smaller/);
  });

  test('asks for a medical certificate only for the restricted zone', async ({ createAccount, signIn, newPass }) => {
    await signIn(await createAccount());
    await newPass.open();
    await newPass.fillHolder(anApplicant({ zone: 'general' }));
    await newPass.continue();
    await expect(newPass.photo).toBeVisible();
    await expect(newPass.medical).toBeHidden();

    await newPass.back();
    await newPass.fillHolder({ zone: 'restricted' });
    await newPass.continue();
    await expect(newPass.medical).toBeVisible();
  });

  test('updates the fee when urgent is ticked', async ({ createAccount, signIn, newPass }) => {
    await signIn(await createAccount());
    await newPass.open();
    await newPass.fillHolder(anApplicant({ months: 24 }));
    await newPass.continue();
    await newPass.attach({ photo: file('photo.png') });
    await newPass.continue();

    await expect(newPass.feeTotal).toHaveText('220 credits');
    await newPass.urgent.check();
    await expect(newPass.feeTotal).toHaveText('270 credits');
  });
});
