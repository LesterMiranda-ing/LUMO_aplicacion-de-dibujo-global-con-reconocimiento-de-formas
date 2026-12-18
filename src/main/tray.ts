import { Menu, Tray, app, nativeImage } from 'electron';
import { drawStore, getMode, toggleMode } from './overlay';
import { openSettingsWindow } from './settingsWindow';
import { hotkeyLabel } from './hotkeys';
import { copyDiagnostics } from './screens';
import { checkForUpdates, openDownload, updateAvailable } from './updates';

let tray: Tray | null = null;

function icon() {
  // Icono 16x16 generado (círculo rojo) para no depender de assets externos.
  const size = 16, buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, inside = (x - 7.5) ** 2 + (y - 7.5) ** 2 <= 49;
    buf[i] = 0xff; buf[i + 1] = 0x3b; buf[i + 2] = 0x30; buf[i + 3] = inside ? 255 : 0;
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

export function createTray() {
  tray = new Tray(icon());
  tray.setToolTip('InkOverlay');
  tray.on('click', toggleMode);
  refreshTray();
}

export function refreshTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: getMode() === 'draw' ? 'Desactivar dibujo' : 'Activar dibujo', click: toggleMode },
    { label: `InkOverlay v${app.getVersion()}`, enabled: false },
    ...(updateAvailable() ? [{ label: `⬇ Nueva versión ${updateAvailable()!.version}: descargar`, click: () => openDownload() }] : []),
    { label: `Atajo: ${hotkeyLabel() || '…'}`, enabled: false },
    { label: 'Limpiar', click: () => drawStore.apply({ k: 'clear' }) },
    { label: 'Ajustes…', click: openSettingsWindow },
    { label: 'Buscar actualizaciones', click: () => { void checkForUpdates(true); } },
    { label: 'Copiar diagnóstico de pantallas', click: () => { void copyDiagnostics(); } },
    { type: 'separator' },
    { label: 'Salir', click: () => app.quit() },
  ]));
}
