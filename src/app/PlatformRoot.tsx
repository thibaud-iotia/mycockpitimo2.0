import { useEffect } from 'react';
import { keepFullHeight } from './iosViewport';

/** Page-wide set-up of the platform the app runs on. */
export function PlatformRoot() {
  useEffect(() => {
    if (window.mycockpit) document.documentElement.dataset.app = 'desktop';
  }, []);
  useEffect(() => keepFullHeight(), []);
  return null;
}
