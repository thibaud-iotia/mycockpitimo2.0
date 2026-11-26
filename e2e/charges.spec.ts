import { expect, plain, test } from './fixtures';

const FIXTURE = 'e2e/fixtures/appel-timci-demo.pdf';

test.describe('Analyse, import et assistant', () => {
  test.beforeEach(async ({ app }) => app.login());

  test("de l'alerte au détail de la ligne, puis à l'assistant", async ({ page, app }) => {
    await page.getByTestId('alert-card').getByRole('button', { name: 'Voir le détail' }).click();
    await expect(app.heading('Analyse des charges')).toBeVisible();
    expect(plain(await page.getByTestId('total-variance').textContent())).toContain('+1,89 €');
    await expect(page.getByText(/arrondi appliqué sur la clé/)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Lot 0012' })).toContainText('Lot 0012 · Parking');

    await page.getByRole('button', { name: 'Écarts seulement' }).click();
    await expect(page.getByTestId('charge-line')).toHaveCount(3);
    await page.getByRole('button', { name: 'Tous les postes' }).click();
    await expect(page.getByTestId('charge-line')).toHaveCount(11);

    await page.getByRole('button', { name: "Demander à l'assistant" }).click();
    await expect(app.heading('Assistant')).toBeVisible();
    await expect(page.getByTestId('msg-user')).toHaveText('Pourquoi un écart sur Ascenseur bât. A (lot 0012) ?');
    await expect(page.getByTestId('msg-bot').last()).toContainText('4,59');
  });

  test("l'assistant rédige un message au syndic et l'historique est conservé", async ({ page, app }) => {
    await app.goCopro('Assistant');
    await page.getByLabel('Votre question').fill('Rédige un message au syndic');
    await page.getByLabel('Votre question').press('Enter');
    await expect(page.getByTestId('msg-bot').last()).toContainText('Madame, Monsieur');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
    await page.getByRole('button', { name: 'Copier' }).click();
    await expect(app.toast()).toContainText('Message copié');
    await page.reload();
    await expect(page.getByTestId('msg-user')).toHaveText('Rédige un message au syndic');
  });

  test("import d'un appel de fonds PDF : lecture sur l'appareil, relecture, enregistrement", async ({ page, app }) => {
    await app.goTab('Importer');
    await expect(page.getByTestId('import-row')).toHaveCount(3);
    await page.getByTestId('file-input').setInputFiles(FIXTURE);

    const review = page.getByTestId('import-review');
    await expect(review).toBeVisible({ timeout: 15_000 });
    await expect(review).toContainText('4ème provision du 1 oct. 2026 au 31 déc. 2026');
    expect(plain(await page.getByTestId('review-total').textContent())).toBe('354,57 €');
    await expect(page.getByTestId('review-line')).toHaveCount(11);
    await expect(review.getByRole('list', { name: 'Vérifications du document' }).locator('.is-ok')).toHaveCount(5);
    await expect(review).toContainText('11 postes · 1 écart significatif');

    await page.getByRole('button', { name: "Enregistrer l'appel" }).click();
    await expect(page.getByText('Analyse terminée')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('11 postes lus · 1 écart significatif détecté')).toBeVisible();
    await expect(page.getByTestId('import-row')).toHaveCount(4);
    await expect(page.getByTestId('import-row').first()).toContainText('appel-timci-demo.pdf');

    await page.getByRole('button', { name: "Voir l'analyse" }).click();
    await expect(app.heading('Analyse des charges')).toBeVisible();
    await page.getByRole('button', { name: 'Écarts seulement' }).click();
    await expect(page.getByTestId('charge-line')).toHaveCount(2);
    await app.goTab('Accueil');
    await expect(page.getByTestId('alert-card')).toContainText('Porte de garage bât. A : +1,60 €');
  });

  test("import : un fichier illisible ou une photo affichent une erreur claire", async ({ page, app }) => {
    await app.goTab('Importer');
    await page.getByTestId('file-input').setInputFiles({ name: 'appel.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 pas un vrai PDF') });
    await expect(page.getByRole('alert')).toContainText('Impossible de lire ce PDF', { timeout: 15_000 });
    await page.getByTestId('file-input').setInputFiles({ name: 'IMG_1.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('jpeg') });
    await expect(page.getByRole('alert')).toContainText('photos arrive bientôt');
    await page.getByTestId('file-input').setInputFiles(FIXTURE);
    await page.getByRole('button', { name: 'Annuler' }).click({ timeout: 15_000 });
    await expect(page.getByText('Importez votre appel de charges')).toBeVisible();
    await expect(page.getByTestId('import-row')).toHaveCount(3);
  });

  test('raccourci iPhone : lien à ajouter dans Raccourcis', async ({ page, app }) => {
    await app.goTab('Importer');
    await page.getByRole('button', { name: 'Ajouter le raccourci' }).click();
    await expect(page.getByTestId('shortcut-help')).toContainText('#/importer?source=raccourci');
  });

  test('export AG en PDF (impression navigateur)', async ({ page, app }) => {
    await page.evaluate(() => {
      (window as unknown as { __printed: number }).__printed = 0;
      window.print = () => void (window as unknown as { __printed: number }).__printed++;
    });
    await app.goTab('Analyse');
    await page.getByRole('button', { name: 'Export AG (PDF)' }).click();
    await expect(app.toast()).toContainText('Export PDF préparé');
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
  });

  test('paiements : échéancier et comparaison', async ({ page, app }) => {
    await app.goTab('Paiements');
    expect(plain(await page.getByTestId('pay-paid').textContent())).toContain('1 063,71 €');
    await expect(page.getByTestId('schedule-row')).toHaveCount(4);
    await expect(page.getByTestId('statement-row')).toHaveCount(11);
    await expect(page.getByTestId('schedule-row').last()).toContainText('À payer');
    // Payment (first version): the selected call becomes paid and is credited on the statement.
    await expect(page.getByRole('checkbox', { name: 'Sélectionner T4 2026' })).toBeChecked();
    await page.getByRole('button', { name: /Payer T4/ }).click();
    await expect(page.getByRole('status')).toContainText('Paiement de');
    await expect(page.getByTestId('schedule-row').last()).toContainText('Payé');
    await expect(page.getByTestId('statement-row')).toHaveCount(12);
    await expect(page.getByTestId('statement-row').last()).toContainText('Paiement enregistré dans Mycockpitimo');
    await expect(page.getByRole('button', { name: /Payer|Sélectionnez/ })).toHaveCount(0);
  });
});
