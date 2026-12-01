/* Runs before the first paint (the CSP forbids inline scripts): iOS takes the colour of the status bar of the web app
   from the page when it opens it, so the page must not start in the colour of another screen. Restores the tone of
   the last screen shown, kept by src/app/screenTone.ts. index.html holds the tone of the first launch (sign-in). */
(function () {
  var tone = null;
  try {
    tone = localStorage.getItem('mci_screen');
  } catch {
    /* storage blocked: first launch tone */
  }
  if (tone !== 'dark' && tone !== 'light') return;
  document.documentElement.setAttribute('data-screen', tone);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', tone === 'dark' ? '#08080C' : '#F7F7FB');
})();
