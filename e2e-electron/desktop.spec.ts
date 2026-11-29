import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Smoke test of the desktop shell on the production build (npm run build first).
// A throwaway profile keeps runs independent (Electron persists localStorage in its userData dir).
test('l’application desktop démarre et ouvre le cockpit', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'mci-electron-'));
  const app = await electron.launch({ args: ['.', `--user-data-dir=${profile}`], env: { ...process.env, ELECTRON_START_URL: '' } });
  try {
    const win = await app.firstWindow();
    await expect(win.getByRole('heading', { name: 'Bon retour' })).toBeVisible();
    expect(await win.evaluate(() => window.mycockpit?.isDesktop)).toBe(true);
    expect(await win.evaluate(() => location.protocol)).toBe('file:');
    await win.getByRole('button', { name: 'Se connecter' }).click();
    await expect(win.getByRole('heading', { name: 'Bonjour Jean' })).toBeVisible();

    // No system title bar: the page fills the window, Windows draws its buttons over the drag strip.
    const strip = win.getByTestId('titlebar');
    await expect(strip).toHaveCount(1);
    expect(await win.evaluate(() => (navigator as unknown as { windowControlsOverlay: { visible: boolean } }).windowControlsOverlay.visible)).toBe(true);
    expect(await strip.evaluate((el) => getComputedStyle(el).getPropertyValue('-webkit-app-region'))).toBe('drag');
    const stripBox = (await strip.boundingBox())!;
    expect(stripBox).toMatchObject({ x: 0, y: 0 });
    expect(stripBox.height).toBeGreaterThanOrEqual(30);
    // Nothing to click under the strip: it would move the window instead.
    const theme = win.getByRole('button', { name: /thème sombre/ });
    expect((await theme.boundingBox())!.y).toBeGreaterThanOrEqual(stripBox.height);

    await expect(win.locator('html')).toHaveAttribute('data-app', 'desktop'); // scrollbar below the buttons

    // The colour of the window buttons follows the theme.
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0]!;
      const set = w.setTitleBarOverlay.bind(w);
      const seen: (string | undefined)[] = ((globalThis as unknown as { symbols: unknown[] }).symbols = []);
      w.setTitleBarOverlay = (o) => {
        seen.push(o.symbolColor);
        set(o);
      };
    });
    await theme.click();
    await win.getByRole('button', { name: /thème clair/ }).click();
    await expect.poll(() => app.evaluate(() => (globalThis as unknown as { symbols: string[] }).symbols)).toEqual(['#F4F4F8', '#14141C']);

    // The PDF reader (pdfjs + its worker) must work from file:// too.
    await win.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Importer' }).click();
    await win.getByTestId('file-input').setInputFiles('e2e/fixtures/appel-timci-demo.pdf');
    await expect(win.getByTestId('review-line')).toHaveCount(11, { timeout: 20_000 });
  } finally {
    await app.close();
    rmSync(profile, { recursive: true, force: true });
  }
});
