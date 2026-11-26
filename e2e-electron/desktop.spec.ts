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

    // The PDF reader (pdfjs + its worker) must work from file:// too.
    await win.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Importer' }).click();
    await win.getByTestId('file-input').setInputFiles('e2e/fixtures/appel-timci-demo.pdf');
    await expect(win.getByTestId('review-line')).toHaveCount(11, { timeout: 20_000 });
  } finally {
    await app.close();
    rmSync(profile, { recursive: true, force: true });
  }
});
