import { expect, test } from './fixtures';

test.describe('Web app installable (raccourci iPhone)', () => {
  test('balises iOS et manifeste valides', async ({ page, request }) => {
    await page.goto('./');
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', './icons/apple-touch-icon.png');
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);

    const manifest = await (await request.get('./manifest.webmanifest')).json();
    expect(manifest).toMatchObject({ short_name: 'Mycockpit', display: 'standalone', lang: 'fr' });
    for (const icon of manifest.icons as { src: string }[]) {
      expect((await request.get('./' + icon.src)).ok(), icon.src).toBe(true);
    }
    expect((await request.get('./icons/apple-touch-icon.png')).ok()).toBe(true);
    expect((await request.get('./sw.js')).ok()).toBe(true);
  });

  test('aucune erreur console au chargement', async ({ page, app }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await app.login();
    await app.goTab('Analyse');
    expect(errors).toEqual([]);
  });
});
