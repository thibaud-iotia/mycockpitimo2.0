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

/** `top`: 0 where iOS draws the status bar above the page (its normal place), else the page goes under it. */
async function iphone16(page: Page, top = SAFE.top) {
  await page.setViewportSize({ ...SCREEN, height: top ? SCREEN.height : SCREEN.height - SAFE.top });
  const cdp = await page.context().newCDPSession(page);
  // Newer than the protocol types shipped with Playwright.
  await cdp.send('Emulation.setSafeAreaInsetsOverride' as 'Emulation.setCPUThrottlingRate', { insets: { ...SAFE, top } } as never);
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

/** Colours painted on the first rows of the screen, other than `color` (give or take the rounding of gradients). */
async function strayColors(page: Page, rows: number, color: string) {
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: SCREEN.width, height: rows }, scale: 'css' });
  return page.evaluate(async ([src, expected]) => {
    const rgb = expected!.match(/\d+/g)!.map(Number);
    const img = new Image();
    img.src = src!;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const seen = new Set<string>();
    for (let i = 0; i < px.length; i += 4) if (rgb.some((v, n) => Math.abs(v - px[i + n]!) > 2)) seen.add(`rgb(${px[i]}, ${px[i + 1]}, ${px[i + 2]})`);
    return [...seen];
  }, ['data:image/png;base64,' + png.toString('base64'), color]);
}

/** Fixed or sticky elements at the top edge: iOS takes the colour of the status bar from them, and may not update it. */
const fixedAtTop = (page: Page) =>
  page.evaluate(() => {
    const found = new Set<string>();
    for (const x of [10, window.innerWidth / 2, window.innerWidth - 10]) {
      for (let el = document.elementFromPoint(x, 2); el; el = el.parentElement) {
        if (['fixed', 'sticky'].includes(getComputedStyle(el).position)) found.add(el.className);
      }
    }
    return [...found];
  });

/** What iOS takes the colour of the status bar from, without such an element. */
const barColors = (page: Page) =>
  page.evaluate(() => ({
    meta: document.querySelector('meta[name="theme-color"]')!.getAttribute('content'),
    page: getComputedStyle(document.body).backgroundColor,
  }));

const DARK = { meta: '#08080C', page: 'rgb(8, 8, 12)' };
const LIGHT = { meta: '#F7F7FB', page: 'rgb(247, 247, 251)' };

/** The page starts in the colour given to the status bar: no edge between them. */
async function expectTop(page: Page, tone: typeof DARK, rows: number, where?: string) {
  await expect.poll(() => barColors(page), where).toEqual(tone);
  expect(await fixedAtTop(page), where).toEqual([]);
  expect(await strayColors(page, rows, tone.page), where).toEqual([]);
}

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
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
    const login = (await page.locator('.login').boundingBox())!;
    expect(login).toMatchObject({ x: 0, y: 0, width: SCREEN.width });
    expect(login.height).toBeGreaterThanOrEqual(SCREEN.height);
    await expectTop(page, DARK, SAFE.top);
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

  for (const top of [0, SAFE.top]) {
    test(`le fond monte jusqu’en haut sur tous les écrans (zone sûre ${top} px)`, async ({ page, app }) => {
      test.slow();
      await iphone16(page, top);
      const rows = top || 2; // below, the sign-in glow may begin
      await page.goto('./#/connexion');
      await expect(page.getByRole('heading', { name: 'Bon retour' })).toBeVisible();
      await expectTop(page, DARK, rows, 'connexion');
      await app.login();
      for (const tone of [LIGHT, DARK]) {
        if (tone === DARK) await page.getByRole('button', { name: /thème sombre/ }).click();
        for (const [route, title] of ROUTES) {
          const where = `${tone.meta} ${route}`;
          await page.goto(`./#/${route}`);
          await expect(app.heading(title)).toBeVisible();
          await expectTop(page, tone, rows, where);
          if (!top) continue;
          // The content never shows behind the clock.
          await page.locator('.main').evaluate((el) => el.scrollTo(0, 120));
          expect(await strayColors(page, rows, tone.page), where).toEqual([]);
          await page.locator('.main').evaluate((el) => el.scrollTo(0, 0));
        }
        await page.goto('./#/');
        await expect(app.heading('Bonjour Jean')).toBeVisible();
        expect((await page.locator('.page-header').boundingBox())!.y).toBeGreaterThan(top);
      }
      await page.goto('./#/bienvenue'); // always light
      await expect(page.locator('.onboarding__title')).toBeVisible();
      await expectTop(page, LIGHT, rows, 'onboarding');
    });
  }

  test('connecté, le haut suit chaque changement de thème', async ({ page, app }) => {
    await iphone16(page, 0);
    await app.login();
    for (let n = 0; n < 2; n++) {
      await expectTop(page, LIGHT, 2);
      await page.getByRole('button', { name: /thème sombre/ }).click();
      await expectTop(page, DARK, 2);
      await page.getByRole('button', { name: /thème clair/ }).click();
    }
    // The page does not bounce and carry the frame away.
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY)).toBe('none');
  });

  test('au lancement, le haut a déjà la couleur du dernier écran', async ({ page, app }) => {
    // The page before the app runs: what iOS sees first.
    const launch = async (tone: typeof DARK) => {
      await page.goto('about:blank');
      await page.route('**/assets/*.js', (r) => r.abort());
      await page.goto('./');
      await expect(page.locator('#root')).toBeEmpty();
      await expectTop(page, tone, SAFE.top);
      await page.unroute('**/assets/*.js');
      await page.goto('about:blank');
    };
    await launch(DARK); // first launch: sign-in
    await app.login();
    await launch(LIGHT);
    await page.goto('./#/');
    await page.getByRole('button', { name: /thème sombre/ }).click();
    await expect.poll(() => barColors(page)).toEqual(DARK);
    await launch(DARK);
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
