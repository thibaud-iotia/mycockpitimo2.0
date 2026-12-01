import { expect, test } from './fixtures';

test.describe('Web app installable (raccourci iPhone)', () => {
  test('balises iOS et manifeste valides', async ({ page, request }) => {
    await page.goto('./');
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
    // iOS 26.1+: each value draws a strip or a veil at the top. Without the tag, the status bar takes the colour of the page.
    await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveCount(0);
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', './icons/apple-touch-icon.png');
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);

    const manifest = await (await request.get('./manifest.webmanifest')).json();
    expect(manifest).toMatchObject({ short_name: 'Mycockpit', display: 'standalone', lang: 'fr' });
    expect(manifest).not.toHaveProperty('theme_color'); // one colour cannot suit every screen: the page gives it
    for (const icon of manifest.icons as { src: string }[]) {
      expect((await request.get('./' + icon.src)).ok(), icon.src).toBe(true);
    }
    expect((await request.get('./icons/apple-touch-icon.png')).ok()).toBe(true);
    expect((await request.get('./boot.js')).ok()).toBe(true);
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
