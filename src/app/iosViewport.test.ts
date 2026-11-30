import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepFullHeight } from './iosViewport';

const set = (target: object, key: string, value: unknown) => Object.defineProperty(target, key, { value, configurable: true, writable: true });
const resize = (height: number, width = 393) => {
  set(window, 'innerWidth', width);
  set(window, 'innerHeight', height);
  window.dispatchEvent(new Event('resize'));
};

describe('hauteur de la web app iPhone après le clavier', () => {
  let stop = () => {};
  let displays: string[];
  let scrollTo: ReturnType<typeof vi.fn>;
  const field = (id: 'a' | 'b') => document.querySelector<HTMLInputElement>('#' + id)!;
  const screen = () => document.querySelector<HTMLElement>('#root > :first-child')!;

  const start = (standalone: boolean | undefined, className = 'shell--mobile') => {
    document.body.innerHTML = `<div id="root"><div class="${className}"><main class="main"><input id="a"><input id="b"></main></div></div>`;
    displays = [];
    // Every forced layout, with the display value of the screen at that moment.
    Object.defineProperty(screen(), 'offsetHeight', { get: () => displays.push(screen().style.display) });
    set(navigator, 'standalone', standalone);
    resize(852);
    stop = keepFullHeight();
  };
  const closeKeyboard = () => {
    field('a').focus();
    field('a').blur();
    vi.advanceTimersByTime(1000);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    scrollTo = vi.fn();
    set(window, 'scrollTo', scrollTo);
    set(window, 'scrollY', 0);
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    document.body.innerHTML = '';
    delete (navigator as { standalone?: boolean }).standalone;
  });

  it('ne fait rien dans un navigateur', () => {
    for (const standalone of [undefined, false]) {
      start(standalone);
      resize(793);
      closeKeyboard();
      expect(displays).toEqual([]);
      expect(scrollTo).not.toHaveBeenCalled();
      stop();
    }
  });

  it('remet la page à son origine, sans refaire la mise en page si la hauteur est la bonne', () => {
    start(true);
    closeKeyboard();
    expect(scrollTo.mock.calls).toEqual([[0, 0]]);
    expect(displays).toEqual([]);
  });

  it('refait la mise en page si de la hauteur manque, et garde le défilement', () => {
    start(true);
    const main = document.querySelector('.main')!;
    main.scrollTop = 240;
    resize(793);
    closeKeyboard();
    expect(displays).toEqual(['none']);
    expect(screen().style.display).toBe('');
    expect(main.scrollTop).toBe(240);
  });

  it('attend la sortie du dernier champ', () => {
    start(true);
    resize(793);
    field('a').focus();
    field('b').focus();
    vi.advanceTimersByTime(1000);
    expect(displays).toEqual([]);
    field('b').blur();
    vi.advanceTimersByTime(1000);
    expect(displays).toEqual(['none']);
  });

  it('garde la position d’un écran qui fait défiler la page (connexion)', () => {
    start(true, 'login');
    set(window, 'scrollY', 120);
    closeKeyboard();
    expect(scrollTo).not.toHaveBeenCalled();
    resize(793);
    closeKeyboard();
    expect(scrollTo.mock.calls).toEqual([[0, 120]]);
  });

  it('une rotation n’est pas une perte de hauteur', () => {
    start(true);
    resize(393, 852);
    closeKeyboard();
    expect(displays).toEqual([]);
  });

  it('n’écoute plus une fois arrêté', () => {
    start(true);
    resize(793);
    field('a').focus();
    field('a').blur();
    stop();
    vi.advanceTimersByTime(1000);
    closeKeyboard();
    expect(displays).toEqual([]);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
