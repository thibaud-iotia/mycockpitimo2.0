import type { Page } from '@playwright/test';
import { expect, isMobile, test } from './fixtures';

// Layout of the home-screen web app on an iPhone 16 (notch and home indicator included).
const SCREEN = { width: 393, height: 852 };
const SAFE = { top: 59, bottom: 34 };
const GUTTER = 20;
const ROUTES: [path: string, title: string][] = [
  ['', 'Bonjour Jean'],
  ['analyse', 'Analyse des charges'],
  ['importer', 'Importer'],
  ['paiements', 'Paiements'],
  ['copro', 'Ma copropriété'],
  ['copro/assistant', 'Assistant'],
  ['copro/documents', 'Documents'],
  ['copro/ag', 'Assemblée générale'],
  ['copro/ag/modifier', 'Assemblée générale'],
  ['copro/budget', 'Budget de la copro'],
  ['copro/signalements', 'Signalements'],
  ['copro/tendances', 'Tendances'],
  ['profil', 'Profil'],
];

async function iphone16(page: Page) {
  await page.setViewportSize(SCREEN);
  const cdp = await page.context().newCDPSession(page);
  // Newer than the protocol types shipped with Playwright.
  await cdp.send('Emulation.setSafeAreaInsetsOverride' as 'Emulation.setCPUThrottlingRate', { insets: SAFE } as never);
}

/** Space left between the texts of the page and the edges of the screen. */
const gutters = (page: Page) =>
  page.evaluate(() => {
    let left = Infinity;
    let right = Infinity;
    const walker = document.createTreeWalker(document.querySelector('#root')!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent!.trim() || node.parentElement!.closest('.bottomnav, .toast-region')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of Array.from(range.getClientRects())) {
        if (!r.width) continue;
        left = Math.min(left, r.left);
        right = Math.min(right, window.innerWidth - r.right);
      }
    }
    return { left, right };
  });

/** Fields iOS would zoom on (text under 16px). */
const zoomedFields = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('input:not([type=checkbox]):not([hidden]), textarea, select'))
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => el.outerHTML),
  );

const pageScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);

test.describe('Web app sur iPhone 16', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!isMobile(page), 'téléphone seulement');
    await iphone16(page);
  });

  test('la barre d’onglets reste en bas de l’écran sur tous les écrans', async ({ page, app }) => {
    test.slow();
    await app.login();
    const main = page.locator('.main');
    for (const [route, title] of ROUTES) {
      await page.goto(`./#/${route}`);
      await expect(app.heading(title)).toBeVisible();
      if (route.endsWith('modifier')) await expect(page.getByLabel('Lieu')).toBeVisible();
      const expectAtBottom = async () => {
        const nav = (await page.locator('.bottomnav').boundingBox())!;
        expect(nav.x, route).toBe(0);
        expect(nav.width, route).toBe(SCREEN.width);
        expect(nav.y + nav.height, route).toBe(SCREEN.height);
        // The tabs stay clear of the home indicator, the content ends above the bar.
        const tab = (await page.locator('.bottomnav__tab').first().boundingBox())!;
        expect(tab.y + tab.height, route).toBeLessThanOrEqual(SCREEN.height - SAFE.bottom);
        const box = (await main.boundingBox())!;
        expect(box.y + box.height, route).toBeLessThanOrEqual(nav.y + 0.5);
      };
      await expectAtBottom();
      await main.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await page.evaluate(() => window.scrollTo(0, 10_000));
      await expectAtBottom();
      // Only the content scrolls: nothing can carry the bar away.
      expect(await pageScroll(page), route).toBeLessThanOrEqual(0);
      expect(await page.evaluate(() => window.scrollY), route).toBe(0);
    }
  });

  test('le contenu défile au doigt jusqu’à sa dernière ligne', async ({ page, app }) => {
    await app.login();
    await app.goTab('Paiements');
    await expect(app.heading('Paiements')).toBeVisible();
    const last = page.locator('.main__inner > :last-child');
    const bottom = async () => ((b) => b!.y + b!.height)(await last.boundingBox());
    const nav = (await page.locator('.bottomnav').boundingBox())!;
    expect(await bottom()).toBeGreaterThan(nav.y);
    const cdp = await page.context().newCDPSession(page);
    const swipeUp = async () => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 650 }] });
      for (let y = 630; y > 130; y -= 20) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await expect(async () => {
      await swipeUp();
      expect(await bottom()).toBeLessThanOrEqual(nav.y);
    }).toPass();
  });

  test('marges à gauche et à droite du texte, sans débordement ni zoom', async ({ page, app }) => {
    test.slow();
    await app.login();
    for (const [route, title] of ROUTES) {
      await page.goto(`./#/${route}`);
      await expect(app.heading(title)).toBeVisible();
      if (route.endsWith('modifier')) await expect(page.getByLabel('Lieu')).toBeVisible();
      const g = await gutters(page);
      expect(g.left, route).toBeGreaterThanOrEqual(GUTTER);
      expect(g.right, route).toBeGreaterThanOrEqual(GUTTER);
      expect(await page.locator('.main').evaluate((el) => el.scrollWidth - el.clientWidth), route).toBeLessThanOrEqual(0);
      expect(await zoomedFields(page), route).toEqual([]);
    }
  });

  test('connexion : fond jusqu’en haut de l’écran, marges et pas de zoom', async ({ page }) => {
    await page.goto('./#/connexion');
    await expect(page.getByRole('heading', { name: 'Bon retour' })).toBeVisible();
    await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'black-translucent');
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
    const login = (await page.locator('.login').boundingBox())!;
    expect(login).toMatchObject({ x: 0, y: 0, width: SCREEN.width });
    expect(login.height).toBeGreaterThanOrEqual(SCREEN.height);
    expect(await page.evaluate(() => getComputedStyle(document.body, '::before').content)).toBe('none'); // no band over it
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(8, 8, 12)'); // overscroll
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#08080C');
    expect((await page.locator('.login__inner').boundingBox())!.y).toBeGreaterThanOrEqual(SAFE.top);
    expect(await pageScroll(page)).toBeLessThanOrEqual(0);
    const g = await gutters(page);
    expect(Math.min(g.left, g.right)).toBeGreaterThanOrEqual(GUTTER);
    expect(await zoomedFields(page)).toEqual([]);
    await page.getByRole('button', { name: 'Créer un compte' }).click();
    await expect(page.getByLabel('Nom complet')).toBeVisible();
    expect(await zoomedFields(page)).toEqual([]);
  });

  test('onboarding : sous la barre de statut, marges et pas de zoom', async ({ page, app }) => {
    await app.login();
    await page.goto('./#/bienvenue');
    await expect(page.locator('.onboarding__title')).toBeVisible();
    expect((await page.locator('.onboarding__inner').boundingBox())!.y).toBeGreaterThan(SAFE.top);
    const g = await gutters(page);
    expect(Math.min(g.left, g.right)).toBeGreaterThanOrEqual(GUTTER);
    expect(await zoomedFields(page)).toEqual([]);
  });

  test('thème clair : bande sombre derrière l’heure, contenu en dessous', async ({ page, app }) => {
    await app.login();
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#F7F7FB');
    const band = () =>
      page.evaluate(() => {
        const s = getComputedStyle(document.body, '::before');
        return { position: s.position, top: s.top, height: s.height, color: s.backgroundColor };
      });
    const dark = { position: 'fixed', top: '0px', height: `${SAFE.top}px`, color: 'rgb(8, 8, 12)' };
    expect(await band()).toEqual(dark);
    expect((await page.locator('.page-header').boundingBox())!.y).toBeGreaterThan(SAFE.top);
    await page.getByRole('button', { name: /thème sombre/ }).click();
    expect(await band()).toEqual(dark);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#08080C');
  });

  test('panneau des notifications sous l’en-tête, dans les marges', async ({ page, app }) => {
    await app.login();
    const bell = page.getByRole('button', { name: /^Notifications/ });
    await bell.click();
    const panel = (await page.locator('.notif__panel').boundingBox())!;
    const bellBox = (await bell.boundingBox())!;
    expect(panel.y).toBeGreaterThanOrEqual(bellBox.y + bellBox.height);
    expect(panel.x).toBe(GUTTER);
    expect(panel.width).toBe(SCREEN.width - 2 * GUTTER);
  });

  test('le message de confirmation s’affiche au-dessus de la barre', async ({ page, app }) => {
    await app.login();
    await page.getByRole('button', { name: 'Payer maintenant' }).click();
    const toast = page.locator('.toast');
    await expect(toast).toBeVisible();
    const box = (await toast.boundingBox())!;
    expect(box.y + box.height).toBeLessThan((await page.locator('.bottomnav').boundingBox())!.y);
  });

  test('l’impression n’est pas limitée à la partie visible', async ({ page, app }) => {
    await app.login();
    await app.goTab('Analyse');
    await expect(app.heading('Analyse des charges')).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    const main = await page.locator('.main').evaluate((el) => ({ overflow: getComputedStyle(el).overflowY, hidden: el.scrollHeight - el.clientHeight, height: el.clientHeight }));
    expect(main.overflow).toBe('visible');
    expect(main.hidden).toBeLessThanOrEqual(0);
    expect(main.height).toBeGreaterThan(SCREEN.height);
    expect(await page.locator('.shell').evaluate((el) => getComputedStyle(el).position)).toBe('static');
  });
});
