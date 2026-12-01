import { safeStorage } from '@/data/storage';

/** --ink-950 and --gray-50: the page background of the two themes (also in public/boot.js). */
export const TONE_COLOR = { dark: '#08080C', light: '#F7F7FB' } as const;
/** Read by public/boot.js at the next launch. */
export const TONE_KEY = 'mci_screen';

const store = safeStorage();

/** Tone of the page now: the last screen shown, or what public/boot.js restored. */
export const isDarkScreen = () => document.documentElement.dataset.screen === 'dark';

/**
 * The page background (app.css) and `theme-color` follow the screen shown. Browsers colour their bars with them, and
 * the iPhone web app its status bar, which iOS draws above the page: that is what brings the background up to the top.
 */
export function showScreenTone(dark: boolean) {
  const tone = dark ? 'dark' : 'light';
  document.documentElement.dataset.screen = tone;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', TONE_COLOR[tone]);
  store.set(TONE_KEY, tone);
}
