import { expect, test } from './fixtures';

test.describe('Authentification', () => {
  test('redirige vers la connexion puis ouvre le cockpit', async ({ page, app }) => {
    await page.goto('./');
    await expect(page).toHaveURL(/#\/connexion$/);
    await expect(page.getByRole('heading', { name: 'Bon retour' })).toBeVisible();
    await app.login();
    await expect(page.getByText('Lots 0101 · 0012 · T4 2026')).toBeVisible();
  });

  test('refuse un e-mail invalide', async ({ page }) => {
    await page.goto('./#/connexion');
    await page.getByLabel('Adresse e-mail').fill('pas-un-email');
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page.getByRole('alert')).toHaveText('Adresse e-mail invalide.');
  });

  test('la session survit au rechargement, la déconnexion la ferme', async ({ page, app }) => {
    await app.login();
    await page.reload();
    await expect(app.heading('Bonjour Jean')).toBeVisible();
    await page.getByRole('button', { name: 'Profil' }).or(page.getByRole('button', { name: /Jean Dubois/ })).first().click();
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(page).toHaveURL(/#\/connexion$/);
    await page.goto('./#/analyse');
    await expect(page).toHaveURL(/#\/connexion$/);
  });

  test('création de compte et onboarding en 4 étapes', async ({ page, app }) => {
    await page.goto('./#/connexion');
    await page.getByLabel('Adresse e-mail').fill('marie.curie@example.com');
    await page.getByRole('button', { name: 'Créer un compte' }).click();
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page.getByRole('alert')).toHaveText('Indiquez votre nom.');
    await page.getByLabel('Nom complet').fill('Marie Curie');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page.getByText('Étape 1 sur 4 · Copropriété')).toBeVisible();

    await page.getByLabel('Nom de la copropriété').fill('');
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.getByRole('alert')).toHaveText('Indiquez le nom de la copropriété.');
    await page.getByLabel('Nom de la copropriété').fill('Le Clos des Tilleuls');
    await page.getByRole('button', { name: 'Continuer' }).click();

    await expect(page.getByText('Étape 2 sur 4 · Mon lot')).toBeVisible();
    await page.getByLabel('Tantièmes du lot').fill('250');
    await page.getByLabel('Total des tantièmes').fill('10000');
    await expect(page.getByTestId('share-ratio')).toContainText('2,50');
    await page.getByRole('button', { name: 'Continuer' }).click();

    await expect(page.getByText('Étape 3 sur 4 · Charges')).toBeVisible();
    await page.getByRole('button', { name: 'Mensuelle' }).click();
    await page.getByRole('button', { name: 'Continuer' }).click();

    await expect(page.getByText('Étape 4 sur 4 · Démarrage')).toBeVisible();
    await page.getByRole('switch', { name: "Rappels d'échéance" }).click();
    await page.getByRole('button', { name: 'Ouvrir mon cockpit' }).click();

    await expect(app.heading('Bonjour Marie')).toBeVisible();
    await expect(app.toast()).toContainText('Bienvenue Marie');
    await app.goTab('Copro');
    await expect(page.getByText('Le Clos des Tilleuls').first()).toBeVisible();
    await app.goTab('Paiements');
    await expect(page.getByTestId('schedule-row')).toHaveCount(12);
  });
});
