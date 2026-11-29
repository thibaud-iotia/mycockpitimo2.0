// Minimal, explicit bridge exposed to the renderer (window.mycockpit).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mycockpit', {
  isDesktop: true,
  platform: process.platform,
  printToPDF: (fileName) => ipcRenderer.invoke('print-to-pdf', String(fileName)),
  setTitleBar: (dark) => ipcRenderer.send('set-title-bar', dark === true),
});
