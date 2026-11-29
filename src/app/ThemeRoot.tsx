import { useEffect } from 'react';
import { useTheme } from './providers';

/** Mirrors the theme on <html> so the page background and iOS status bar colour follow it. */
export function ThemeRoot() {
  const { dark } = useTheme();
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#08080C' : '#F7F7FB');
  }, [dark]);
  useEffect(() => {
    if (window.mycockpit) document.documentElement.dataset.app = 'desktop';
  }, []);
  return null;
}
