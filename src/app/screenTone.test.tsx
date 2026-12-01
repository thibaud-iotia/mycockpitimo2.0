import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoRepository } from '@/data/demoRepository';
import { memoryStore } from '@/data/storage';
import { renderApp } from '@/test/renderApp';
import { isDarkScreen, showScreenTone, TONE_COLOR, TONE_KEY } from './screenTone';
import { TitleBar } from './TitleBar';

const file = (path: string) => readFileSync(path, 'utf8');
const boot = () => new Function(file('public/boot.js'))();
const shown = () => ({
  tone: document.documentElement.dataset.screen,
  bar: document.querySelector('meta[name="theme-color"]')!.getAttribute('content'),
});
const DARK = { tone: 'dark', bar: '#08080C' };
const LIGHT = { tone: 'light', bar: '#F7F7FB' };

/** What index.html holds before any script. */
const openPage = () => {
  const page = new DOMParser().parseFromString(file('index.html'), 'text/html');
  document.documentElement.dataset.screen = page.documentElement.dataset.screen;
  document.head.innerHTML = page.querySelector('meta[name="theme-color"]')!.outerHTML;
};

describe('couleur du haut de l’écran (barre de statut iPhone)', () => {
  beforeEach(openPage);

  it('premier lancement : celle de l’écran de connexion', () => {
    boot();
    expect(shown()).toEqual(DARK);
    expect(isDarkScreen()).toBe(true);
  });

  it('lancements suivants : celle du dernier écran affiché, avant le démarrage de l’app', () => {
    for (const [dark, expected] of [[false, LIGHT], [true, DARK]] as const) {
      showScreenTone(dark);
      expect(shown()).toEqual(expected);
      openPage();
      boot();
      expect(shown()).toEqual(expected);
    }
  });

  it('ignore une valeur inconnue et un stockage bloqué', () => {
    localStorage.setItem(TONE_KEY, 'rose');
    boot();
    expect(shown()).toEqual(DARK);
    const storage = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    const blocked = () => {
      throw new Error('blocked');
    };
    Object.defineProperty(window, 'localStorage', { configurable: true, get: blocked });
    try {
      boot();
      expect(shown()).toEqual(DARK);
      showScreenTone(false);
      expect(shown()).toEqual(LIGHT);
    } finally {
      Object.defineProperty(window, 'localStorage', storage);
    }
  });

  it('est en place dès le premier rendu', () => {
    render(<TitleBar dark={false} />);
    expect(shown()).toEqual(LIGHT);
  });

  it('suit l’écran et le thème', async () => {
    const { user } = await renderApp('/', { signedIn: false });
    const signIn = await screen.findByRole('button', { name: 'Se connecter' });
    expect(shown()).toEqual(DARK);
    await user.click(signIn);
    await screen.findByRole('heading', { name: 'Bonjour Jean' });
    expect(shown()).toEqual(LIGHT);
    await user.click(screen.getByRole('button', { name: /thème sombre/ }));
    expect(shown()).toEqual(DARK);
    await user.click(screen.getByRole('button', { name: /thème clair/ }));
    expect(shown()).toEqual(LIGHT);
  });

  it('ne change pas pendant le chargement, tant que l’écran n’est pas connu', async () => {
    const repo = new DemoRepository({ store: memoryStore(), tickMs: 1 });
    repo.getSession = () => new Promise(() => {});
    await renderApp('/', { signedIn: false, repo });
    expect(document.querySelector('.splash')).toBeInTheDocument();
    expect(shown()).toEqual(DARK);
  });

  it('a les mêmes valeurs partout (app, boot.js, CSS)', () => {
    for (const color of Object.values(TONE_COLOR)) expect(file('public/boot.js')).toContain(`'${color}'`);
    expect(file('public/boot.js')).toContain(`'${TONE_KEY}'`);
    expect(file('src/styles/tokens/colors.css')).toContain(`--ink-950: ${TONE_COLOR.dark};`);
    expect(file('src/styles/tokens/colors.css')).toContain(`--gray-50: ${TONE_COLOR.light};`);
  });

  it('boot.js : bloquant, après la balise qu’il modifie, disponible hors ligne', () => {
    const html = file('index.html');
    expect(html).toContain('<script src="/boot.js"></script>');
    expect(html.indexOf('"/boot.js"')).toBeGreaterThan(html.indexOf('name="theme-color"'));
    expect(file('public/sw.js')).toContain("'./boot.js'");
  });
});
