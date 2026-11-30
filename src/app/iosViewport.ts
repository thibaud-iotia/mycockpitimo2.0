/** Smaller differences are not the iOS bug (it is worth the height of the status bar, 47 to 62px). */
const MIN_LOSS = 30;
/** The keyboard closing animation, plus a margin. */
const SETTLE_MS = 350;

const typing = () => document.activeElement?.matches('input, textarea, select') ?? false;

/**
 * iPhone web app (home screen) only. Once the keyboard has closed, iOS can leave the page shifted up, or give it less
 * height than the screen until the app is killed: in both cases the tab bar is no longer at the bottom edge.
 * When the last field loses the focus: put the page back at its origin and, if height is missing, lay the screen out
 * again from scratch, which makes iOS measure it anew. Returns the clean-up function.
 */
export function keepFullHeight(): () => void {
  if (!(navigator as Navigator & { standalone?: boolean }).standalone) return () => {};
  let width = window.innerWidth;
  let full = window.innerHeight;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const measure = () => {
    // Rotation: the height known so far is the one of the other orientation.
    full = window.innerWidth === width ? Math.max(full, window.innerHeight) : window.innerHeight;
    width = window.innerWidth;
  };

  const restore = () => {
    if (typing()) return; // moved to another field: the keyboard is still open
    const screen = document.querySelector<HTMLElement>('#root > :first-child');
    if (!screen) return;
    // Login and onboarding can be taller than the window and scroll the page: only the phone frame never does.
    if (screen.classList.contains('shell--mobile')) window.scrollTo(0, 0);
    if (full - window.innerHeight < MIN_LOSS) return;
    const main = screen.querySelector<HTMLElement>('.main');
    const top = main?.scrollTop ?? 0;
    const pageTop = window.scrollY;
    screen.style.display = 'none';
    void screen.offsetHeight; // forces the layout without the screen
    screen.style.display = '';
    if (main) main.scrollTop = top;
    if (pageTop) window.scrollTo(0, pageTop);
  };

  const onFocusOut = () => {
    clearTimeout(timer);
    timer = setTimeout(restore, SETTLE_MS);
  };

  window.addEventListener('resize', measure);
  document.addEventListener('focusout', onFocusOut);
  return () => {
    clearTimeout(timer);
    window.removeEventListener('resize', measure);
    document.removeEventListener('focusout', onFocusOut);
  };
}
