import { useEffect } from 'react';

/**
 * Windows app only: the window has no system title bar (electron/main.cjs), the page goes up to its top edge.
 * This strip is what the user drags to move the window; the minimise / maximise / close buttons are drawn by
 * Windows over its right end, in the colour that suits the screen below (`dark`).
 */
export function TitleBar({ dark }: { dark: boolean }) {
  useEffect(() => window.mycockpit?.setTitleBar(dark), [dark]);
  return window.mycockpit ? <div className="titlebar no-print" data-testid="titlebar" aria-hidden /> : null;
}
