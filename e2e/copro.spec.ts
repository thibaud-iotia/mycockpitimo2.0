import { expect, plain, test } from './fixtures';

test.describe('Ma copropriété', () => {
  test.beforeEach(async ({ app }) => app.login());

  test('assemblée générale : présence et votes enregistrés', async ({ page, app }) => {
    await app.goCopro('Assemblée générale');
    await expect(page.locator('.ag-hero__date')).toHaveText('18 mars 2027 · 18 h 30');
    await page.getByRole('button', { name: 'Procuration' }).click();
    await expect(app.toast()).toContainText('Réponse enregistrée : procuration');

    const budget = page.getByTestId('resolution').nth(1);
    expect(plain(await budget.textContent())).toContain('environ +45,38 € par an');
    await budget.getByRole('button', { name: 'Contre' }).click();
    await expect(budget.locator('.chip')).toHaveText('Contre');

    const works = page.getByTestId('resolution').nth(2);
    await works.getByRole('button', { name: /Ravalement/ }).click();
    expect(plain(await works.textContent())).toContain('1 025,00 €, étalée sur 8 appels de 128,13 €');

    await page.reload();
    await expect(page.getByRole('button', { name: 'Procuration' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('resolution').nth(1).locator('.chip')).toHaveText('Contre');
  });

  test('signalement avec photo', async ({ page, app }) => {
    await app.goCopro('Signalements');
    await expect(page.getByTestId('incident')).toHaveCount(2);
    await page.getByRole('button', { name: 'Signaler un problème' }).click();
    await page.getByRole('button', { name: 'Fuite' }).click();
    await page.getByLabel('Lieu').fill('Cave 12');
    await page.getByLabel('Description').fill('Tuyau qui goutte');
    await page.getByTestId('incident-photo').setInputFiles({ name: 'fuite.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff]) });
    await expect(page.getByText('✓ 1 photo ajoutée (fuite.jpg)')).toBeVisible();
    await page.getByRole('button', { name: 'Envoyer au syndic' }).click();
    await expect(app.toast()).toContainText('Signalement envoyé au syndic');
    await expect(page.getByTestId('incident')).toHaveCount(3);
    await expect(page.getByTestId('incident').first()).toContainText('Fuite : Tuyau qui goutte');
    await expect(page.getByTestId('incident').first()).toContainText('Envoyé');
  });

  test('documents : recherche, filtres et mode hors ligne mémorisé', async ({ page, app }) => {
    await app.goCopro('Documents');
    await expect(page.getByTestId('doc-row')).toHaveCount(8);
    await page.getByLabel('Rechercher un document').fill('contrat');
    await expect(page.getByTestId('doc-row')).toHaveCount(2);
    await page.getByLabel('Rechercher un document').fill('');
    await page.getByRole('group', { name: 'Catégories' }).getByRole('button', { name: 'Diagnostics' }).click();
    await expect(page.getByTestId('doc-row')).toHaveCount(2);

    const row = page.getByTestId('doc-row').first();
    await row.getByRole('button', { name: 'Télécharger' }).click();
    await expect(app.toast()).toContainText('Disponible hors ligne');
    await page.reload();
    await page.getByRole('group', { name: 'Catégories' }).getByRole('button', { name: 'Diagnostics' }).click();
    await expect(page.getByTestId('doc-row').first().getByRole('button', { name: 'Hors ligne ✓' })).toBeVisible();
  });

  test("documents : import d'un PDF, ouverture et suppression", async ({ page, app }) => {
    await app.goCopro('Documents');
    await page.getByRole('button', { name: 'Ajouter un PDF' }).click();
    await page.getByTestId('document-file').setInputFiles({ name: 'PV_AG-2027.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
    await expect(page.getByLabel('Nom')).toHaveValue('PV AG 2027');
    await expect(page.getByLabel('Catégorie', { exact: true })).toHaveValue('AG');
    await page.getByLabel('Date').fill('2027-03-20');
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(app.toast()).toContainText('Document ajouté');
    await expect(page.getByTestId('doc-row')).toHaveCount(9);
    await expect(page.getByTestId('doc-row').first()).toContainText('PV AG 2027');

    // The file stays on the device (demo mode) and opens in the browser's PDF viewer.
    // (Headless Chromium has no PDF viewer: window.open is recorded instead of followed.)
    await page.evaluate(() => {
      const w = window as unknown as { __opened: string[]; open: (u: string) => object };
      w.__opened = [];
      w.open = (u: string) => (w.__opened.push(u), {});
    });
    await page.getByRole('button', { name: 'Ouvrir PV AG 2027' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened)).toEqual([expect.stringMatching(/^blob:/)]);
    // Example documents of the demo have no file.
    await page.getByRole('button', { name: /^Ouvrir Règlement/ }).click();
    await expect(app.toast()).toContainText("document d'exemple");

    // A non-PDF file is refused.
    await page.getByRole('button', { name: 'Ajouter un PDF' }).click();
    await page.getByTestId('document-file').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8]) });
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('PDF');
    await page.getByRole('button', { name: 'Annuler' }).click();

    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Supprimer PV AG 2027' }).click();
    await expect(page.getByTestId('doc-row')).toHaveCount(8);
  });

  test('budget et santé : saisie par le copropriétaire', async ({ page, app }) => {
    await app.goTab('Copro');
    await page.getByRole('button', { name: 'Mettre à jour les chiffres' }).click();
    await expect(app.heading('Budget de la copro')).toBeVisible();
    await expect(page.getByTestId('budget-item')).toHaveCount(4);
    await page.getByRole('button', { name: 'Supprimer le poste 4' }).click();
    await page.getByLabel('Montant du poste 1').fill('80 000');
    await page.getByLabel('Impayés des copropriétaires (% des charges)').fill('10');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(app.toast()).toContainText('Budget enregistré');
    await expect(app.heading('Ma copropriété')).toBeVisible();
    await expect(page.locator('.split-row')).toHaveCount(3);
    // Unpaid 10 % scores 80 instead of 92: the health score drops from 82 to (80 + 92 + 62) / 3 = 78.
    await expect(page.getByRole('img', { name: '78/100' })).toBeVisible();
  });

  test('assemblée générale : saisie de la convocation', async ({ page, app }) => {
    await app.goCopro('Assemblée générale');
    await page.getByRole('button', { name: 'Modifier' }).click();
    await expect(page.getByTestId('resolution-form')).toHaveCount(4);
    await page.getByLabel('Lieu').fill('Mairie du 3e');
    await page.getByRole('button', { name: 'Supprimer la résolution 1' }).click();
    await page.getByRole('button', { name: 'Ajouter une résolution' }).click();
    const added = page.getByTestId('resolution-form').last();
    await added.getByLabel('Titre').fill('Remplacement de la porte du parking');
    await added.getByRole('button', { name: 'Travaux' }).click();
    await added.getByLabel("Montant pour l'immeuble (€)").fill('12 000');
    await added.getByLabel("Nombre d'appels").fill('2');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(app.toast()).toContainText('Assemblée générale enregistrée');
    await expect(page.locator('.ag-hero')).toContainText('Mairie du 3e');
    await expect(page.getByTestId('resolution')).toHaveCount(4);
    const last = page.getByTestId('resolution').last();
    await last.getByRole('button', { name: /Remplacement de la porte/ }).click();
    // 12 000 € × 125/10000 (both lots) = 150 €, over 2 calls.
    expect(plain(await last.textContent())).toContain('150,00 €, étalée sur 2 appels de 75,00 €');

    // Removing the assembly.
    await page.getByRole('button', { name: 'Modifier' }).click();
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: "Supprimer l'AG" }).click();
    await expect(page.getByRole('button', { name: 'Planifier une AG' })).toBeVisible();
  });

  test('tendances et santé de la copro calculées', async ({ page, app }) => {
    await app.goTab('Copro');
    await expect(page.getByRole('img', { name: '82/100' })).toBeVisible();
    await app.goCopro('Tendances');
    expect(plain(await page.getByTestId('trend-summary').textContent())).toBe('Depuis 2022 : +17,7 % · soit 4,2 % par an');
    await expect(page.getByText('vous 24,9')).toBeVisible();
  });

  test('profil : nom et mot de passe modifiables', async ({ page, app }) => {
    await page.goto('./#/profil');
    await page.getByRole('button', { name: 'Modifier mon nom' }).click();
    await page.getByLabel('Nom complet').fill('Marie Curie');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(app.toast()).toContainText('Nom enregistré');
    await expect(page.getByTestId('profile-name')).toHaveText('Marie Curie');
    await page.reload();
    await expect(page.getByTestId('profile-name')).toHaveText('Marie Curie');

    await page.getByRole('button', { name: 'Modifier mon mot de passe' }).click();
    await page.getByLabel('Mot de passe actuel').fill('motdepasse');
    await page.getByLabel('Nouveau mot de passe').fill('nouveau-secret');
    await page.getByLabel('Confirmer le mot de passe').fill('autre-secret');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('alert')).toHaveText('Les deux mots de passe sont différents.');
    await page.getByLabel('Confirmer le mot de passe').fill('nouveau-secret');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(app.toast()).toContainText('Mot de passe modifié');
    await app.goTab('Accueil');
    await expect(app.heading('Bonjour Marie')).toBeVisible();
  });

  test('profil : préférences et export des données', async ({ page }) => {
    await page.goto('./#/profil');
    const sw = page.getByRole('switch', { name: 'Rappel assemblée générale' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    // Alert threshold: chosen in the profile, persisted and echoed in the notification setting.
    const thresholds = page.getByRole('group', { name: "Seuil d'alerte" });
    await expect(thresholds.getByRole('button', { name: '1 €' })).toHaveAttribute('aria-pressed', 'true');
    await thresholds.getByRole('button', { name: '2 €' }).click();
    await expect(thresholds.getByRole('button', { name: '2 €' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText("Dès qu'un poste dépasse 2 €")).toBeVisible();
    await page.reload();
    await expect(page.getByRole('group', { name: "Seuil d'alerte" }).getByRole('button', { name: '2 €' })).toHaveAttribute('aria-pressed', 'true');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Télécharger mes données' }).click();
    expect((await download).suggestedFilename()).toBe('mycockpitimo-mes-donnees.json');
  });
});
