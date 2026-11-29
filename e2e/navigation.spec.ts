import { expect, isMobile, plain, test } from './fixtures';

test.describe('Navigation et mise en page', () => {
  test.beforeEach(async ({ app }) => app.login());

  test('tous les onglets et sous-pages copro sont accessibles', async ({ page, app }) => {
    const tabs = [
      ['Analyse', 'Analyse des charges'],
      ['Importer', 'Importer'],
      ['Paiements', 'Paiements'],
      ['Copro', 'Ma copropriété'],
      ['Accueil', 'Bonjour Jean'],
    ] as const;
    for (const [tab, title] of tabs) {
      await app.goTab(tab);
      await expect(app.heading(title)).toBeVisible();
    }
    const subs = [
      ['Assistant', 'Assistant'],
      ['Documents', 'Documents'],
      ['Assemblée générale', 'Assemblée générale'],
      ['Signalements', 'Signalements'],
      ['Tendances', 'Tendances'],
    ] as const;
    for (const [card, title] of subs) {
      await app.goCopro(card);
      await expect(app.heading(title)).toBeVisible();
      // Sub-pages keep the "Copro" tab highlighted and offer a way back.
      await expect(page.getByRole('link', { name: '← Ma copropriété' })).toBeVisible();
    }
    await page.getByRole('link', { name: '← Ma copropriété' }).click();
    await expect(app.heading('Ma copropriété')).toBeVisible();
  });

  test('mise en page adaptée à la largeur (barre latérale / barre d’onglets)', async ({ page }) => {
    if (isMobile(page)) {
      await expect(page.locator('.bottomnav')).toBeVisible();
      await expect(page.locator('.sidebar')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Profil' })).toBeVisible();
    } else {
      await expect(page.locator('.sidebar')).toBeVisible();
      await expect(page.locator('.bottomnav')).toHaveCount(0);
      await expect(page.getByText('Raccourci iPhone')).toBeVisible();
    }
    // No horizontal scroll at any width.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('un nom très long ne dépasse ni de la carte du menu ni de la page', async ({ page }) => {
    // Without spaces (an e-mail address, shown while the account has no name): nowhere to wrap.
    for (const name of ['jean-christophe.de-la-rochefoucauld-montmorency@example-copropriete.com', 'Marie-Antoinette Josèphe de Habsbourg-Lorraine d’Autriche']) {
      await page.evaluate((fullName) => {
        const c = JSON.parse(localStorage.getItem('mci_demo_data_v2')!);
        c.profile.fullName = fullName;
        c.lots = Array.from({ length: 8 }, (_, n) => ({ ...c.lots[0], id: `lot-${n}`, number: `010${n}` }));
        localStorage.setItem('mci_demo_data_v2', JSON.stringify(c));
      }, name);
      await page.reload();
      for (const [path, title] of [['', /^Bonjour/], ['profil', 'Profil']] as const) {
        await page.goto(`./#/${path}`);
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
        if (!isMobile(page)) {
          const card = page.locator('.sidebar__me');
          expect((await card.getAttribute('title'))!.startsWith(name)).toBe(true); // full name on hover
          const inner = (await page.locator('.sidebar__foot').boundingBox())!;
          for (const el of [card, card.locator('span.block'), card.locator('small')]) {
            const box = (await el.boundingBox())!;
            expect(box.x + box.width).toBeLessThanOrEqual(inner.x + inner.width);
          }
          expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      }
    }
  });

  test('le thème sombre est mémorisé', async ({ page }) => {
    await page.getByRole('button', { name: /thème sombre/ }).click();
    await expect(page.locator('.shell')).toHaveClass(/theme-dark/);
    await page.reload();
    await expect(page.locator('.shell')).toHaveClass(/theme-dark/);
    await page.getByRole('button', { name: /thème clair/ }).click();
    await expect(page.locator('.shell')).toHaveClass(/theme-light/);
  });

  test('accueil : montant dû, alerte et budget', async ({ page }) => {
    expect(plain(await page.getByTestId('remaining').textContent())).toBe('354,57 €');
    await expect(page.getByTestId('alert-card')).toContainText('Ascenseur bât. A');
    await expect(page.getByText('Mon budget 2026')).toBeVisible();
    // Payment (first version): records the amount due as paid.
    await page.getByRole('button', { name: 'Payer maintenant' }).click();
    await expect(page.getByRole('status')).toContainText('Paiement de 354,57');
    await expect(page.getByText('Solde en votre faveur')).toHaveCount(0);
    await expect(page.getByTestId('remaining')).toHaveText(/^0,00\s€$/);
    await expect(page.getByRole('button', { name: 'Payer maintenant' })).toHaveCount(0);
  });
});
