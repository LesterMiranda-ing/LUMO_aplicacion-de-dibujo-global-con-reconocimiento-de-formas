import { BrowserWindow } from 'electron';
import * as path from 'path';
import { setSettingsLock } from './overlay';

let win: BrowserWindow | null = null;

export function openSettingsWindow() {
  if (win && !win.isDestroyed()) { win.show(); win.focus(); return; }
  win = new BrowserWindow({
    width: 540, height: 780, title: 'InkOverlay — Ajustes', autoHideMenuBar: true,
    backgroundColor: '#1c1c1e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver', 1); // por encima de los overlays, si no quedaría tapada
  win.loadFile(path.join(__dirname, '..', 'renderer', 'settings.html'));
  setSettingsLock(true);   // overlay en "atravesar" y barra bloqueada hasta cerrar esta ventana
  win.on('closed', () => { win = null; setSettingsLock(false); });
}
