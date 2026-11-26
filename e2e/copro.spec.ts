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

  test('tendances et santé de la copro calculées', async ({ page, app }) => {
    await app.goTab('Copro');
    await expect(page.getByRole('img', { name: '82/100' })).toBeVisible();
    await app.goCopro('Tendances');
    expect(plain(await page.getByTestId('trend-summary').textContent())).toBe('Depuis 2022 : +17,7 % · soit 4,2 % par an');
    await expect(page.getByText('vous 24,9')).toBeVisible();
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
