import { expect, test as base, type Page } from '@playwright/test';

/** Each Playwright test gets a fresh browser context, hence a fresh demo dataset (localStorage). */
export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    await use(new App(page));
  },
});
export { expect };

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 900;

export class App {
  constructor(readonly page: Page) {}

  async login() {
    await this.page.goto('./#/connexion');
    await this.page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(this.page.getByRole('heading', { name: 'Bonjour Jean' })).toBeVisible();
  }

  /** Main navigation: sidebar on desktop, bottom tab bar on mobile. */
  nav() {
    return this.page.getByRole('navigation', { name: 'Navigation principale' });
  }

  async goTab(label: 'Accueil' | 'Analyse' | 'Importer' | 'Paiements' | 'Copro') {
    await this.nav().getByRole('link', { name: label }).click();
  }

  async goCopro(card: 'Assistant' | 'Documents' | 'Assemblée générale' | 'Signalements' | 'Tendances') {
    await this.goTab('Copro');
    await this.page.getByRole('button', { name: new RegExp('^' + card) }).click();
  }

  toast() {
    return this.page.getByRole('status');
  }

  heading(name: string) {
    return this.page.getByRole('heading', { level: 1, name });
  }
}

/** Text with regular spaces instead of the no-break spaces produced by Intl. */
export const plain = (s: string | null) => (s ?? '').replace(/[  ]/g, ' ');
