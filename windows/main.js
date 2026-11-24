'use strict';
/* تهران‌یاب — Electron wrapper
 * Loads the fully-offline single-file app (app/index.html, all data embedded).
 * No network is required at runtime; the optional "⏱ live ETA" button only
 * works when a connection is available and fails gracefully offline. */
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 440,
    height: 860,
    minWidth: 360,
    minHeight: 480,
    backgroundColor: '#0b1220',
    autoHideMenuBar: true,
    title: 'تهران‌یاب — مسیریاب مترو و اتوبوس',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  /* external links (Snapp/Tapsi etc.) → default browser; app stays on the offline page */
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); }
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
