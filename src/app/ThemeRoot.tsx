import { useEffect } from 'react';
import { keepFullHeight } from './iosViewport';
import { useTheme } from './providers';

/** Mirrors the theme on <html> so the page background follows it. */
export function ThemeRoot() {
  const { dark } = useTheme();
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);
  useEffect(() => {
    if (window.mycockpit) document.documentElement.dataset.app = 'desktop';
  }, []);
  useEffect(() => keepFullHeight(), []);
  return null;
}
