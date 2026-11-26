import { useEffect, useState } from 'react';

/** Mockup breakpoint: sidebar layout from 900px, bottom tab bar below. */
export const DESKTOP_QUERY = '(min-width: 900px)';

const match = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(DESKTOP_QUERY).matches : true);

export function useIsDesktop() {
  const [desktop, setDesktop] = useState(match);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(DESKTOP_QUERY);
    const on = () => setDesktop(mq.matches);
    mq.addEventListener('change', on);
    on();
    return () => mq.removeEventListener('change', on);
  }, []);
  return desktop;
}
