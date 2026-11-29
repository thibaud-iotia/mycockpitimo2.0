// Mycockpitimo desktop shell. Loads the Vite build (dist/index.html) or the dev server (ELECTRON_START_URL).
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

const DEV_URL = process.env.ELECTRON_START_URL;

// Windows shows notifications (HTML5 Notification from the renderer) only for an app with an AppUserModelID;
// it must match build.appId in package.json (the NSIS installer registers it on the Start menu shortcut).
if (process.platform === 'win32') app.setAppUserModelId('fr.mycockpitimo.app');

// No system title bar: the page is drawn up to the top of the window (src/app/TitleBar.tsx) and Windows draws its
// buttons over it, without background. Colours: --gray-900 / --text-hi and --surface-page of the two themes.
const TITLE_BAR_HEIGHT = 36;
const titleBarOverlay = (dark) => ({ color: '#00000000', symbolColor: dark ? '#F4F4F8' : '#14141C', height: TITLE_BAR_HEIGHT });

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 600,
    title: 'Mycockpitimo',
    backgroundColor: '#F7F7FB',
    icon: path.join(__dirname, '..', 'dist', 'icons', 'icon-512.png'),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBarOverlay(true), // the first screen (sign-in) is dark
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  // External links open in the default browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = DEV_URL ? url.startsWith(DEV_URL) : url.startsWith('file://');
    if (!allowed) {
      event.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
}

// The screen shown (or its theme) changed.
ipcMain.on('set-title-bar', (event, dark) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  win.setBackgroundColor(dark ? '#08080C' : '#F7F7FB'); // seen while the window is being enlarged
  if (process.platform !== 'darwin') win.setTitleBarOverlay(titleBarOverlay(dark));
});

// "Export AG (PDF)": render the current page with print CSS and save it where the user chooses.
ipcMain.handle('print-to-pdf', async (event, fileName) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    defaultPath: typeof fileName === 'string' ? fileName : 'mycockpitimo.pdf',
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return null;
  const data = await event.sender.printToPDF({ printBackground: true, pageSize: 'A4' });
  await fs.writeFile(filePath, data);
  return filePath;
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
