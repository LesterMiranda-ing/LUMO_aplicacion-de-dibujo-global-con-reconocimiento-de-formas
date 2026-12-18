import { app, BrowserWindow, ipcMain, clipboard, nativeImage } from 'electron';
import { IPC, Settings } from '../shared/types';
import type { Op } from './drawstore';
import { broadcastData, broadcastExcept, drawStore, lensDragEnd, lensDragStart, lensStart, lensStop, initOverlays, markEscapeHandled, onModeChange, setMode, setPassThrough, setWindowIgnore, withOverlaysHidden } from './overlay';
import { compositeAnnotated, savePng } from '../capture/capture';
import { captureSource, displayOf, sourceForWindow } from './screens';
import { openSettingsWindow } from './settingsWindow';
import { registerAll, registerToggle, syncDrawKeys, unregisterAll } from './hotkeys';
import { createTray, refreshTray } from './tray';
import { onUpdateChange, startUpdateChecks } from './updates';
import { getSettings, setSettings } from './settings';

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => setMode('draw'));

  app.whenReady().then(() => {
    app.setAppUserModelId('com.inkoverlay.app');   // necesario para las notificaciones de Windows
    initOverlays();
    createTray();
    registerAll(getSettings().toggleHotkey);
    refreshTray();
    onUpdateChange(refreshTray);
    startUpdateChecks();

    onModeChange(() => { syncDrawKeys(); refreshTray(); });

    ipcMain.on(IPC.modeChanged, (_e, m: 'draw' | 'passive') => {
      if (m === 'draw' || m === 'passive') setMode(m, true);
    });
    ipcMain.on(IPC.passThrough, (_e, v: boolean) => setPassThrough(!!v));
    ipcMain.on(IPC.setIgnore, (e, v: boolean) => setWindowIgnore(e.sender, !!v));
    ipcMain.handle(IPC.settingsGet, () => getSettings());
    ipcMain.handle(IPC.settingsSet, (_e, patch: Partial<Settings>) => {
      const prev = getSettings().toggleHotkey;
      const next = setSettings(patch);
      if (next.toggleHotkey !== prev && !registerToggle(next.toggleHotkey)) {
        const reverted = setSettings({ toggleHotkey: prev });
        registerToggle(prev);
        return reverted;
      }
      broadcastData(IPC.settingsChanged, next);
      return next;
    });
    ipcMain.handle(IPC.lensStart, (e) => lensStart(e.sender).catch((err) => { console.error('lensStart', err); return null; }));
    ipcMain.on(IPC.lensStop, (e) => lensStop(e.sender));
    // dibujos compartidos entre pantallas
    ipcMain.on(IPC.drawOp, (_e, op: Op) => drawStore.apply(op));
    ipcMain.on(IPC.drawLive, (e, msg: unknown) => {        // el trazo en curso se reenvía a las OTRAS pantallas
      if (!getSettings().drawAcrossScreens) return;
      broadcastExcept(e.sender.id, IPC.drawLive, msg);
    });
    ipcMain.on(IPC.lensDragStart, (e, p) => lensDragStart(e.sender, p));
    ipcMain.on(IPC.lensDragEnd, () => lensDragEnd());
    ipcMain.on(IPC.escapeHandled, () => markEscapeHandled());
    ipcMain.on(IPC.openSettings, () => openSettingsWindow());
    // Foto de LA pantalla de la ventana que lo pide (sin overlays).
    const shotOf = async (sender: Electron.WebContents): Promise<Buffer> => {
      const win = BrowserWindow.fromWebContents(sender);
      if (!win) throw new Error('ventana no encontrada');
      const found = await sourceForWindow(win);           // con la marca visible si hace falta, ANTES de ocultar overlays
      if (!found) throw new Error('No se pudo emparejar la pantalla (tray > Copiar diagnóstico)');
      const png = await withOverlaysHidden(() => captureSource(found.id, displayOf(win)));
      if (!png) throw new Error('La captura salió vacía');
      return png;
    };
    ipcMain.handle(IPC.grabScreen, async (e) => {
      try { return `data:image/png;base64,${(await shotOf(e.sender)).toString('base64')}`; }
      catch (err) { console.error('grabScreen', err); return null; }
    });
    ipcMain.handle(IPC.captureRequest, async (e, req?: { overlayDataUrl?: string }) => {
      try {
        const shot = await shotOf(e.sender);
        const png = req?.overlayDataUrl ? await compositeAnnotated(shot, req.overlayDataUrl) : shot;
        const file = savePng(png);
        clipboard.writeImage(nativeImage.createFromBuffer(png));
        return { ok: true, path: file };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    });
  });

  // La app vive en la bandeja: no salir al cerrar ventanas.
  app.on('window-all-closed', () => { /* noop */ });
  app.on('will-quit', unregisterAll);
}
