import { BrowserWindow, Display, desktopCapturer, screen } from 'electron';
import * as path from 'path';
import { IPC } from '../shared/types';
import { clearScreenCache, displayOf, sourceForWindow } from './screens';
import { DrawStore } from './drawstore';
import { fadeAlpha } from '../renderer/render';
import { getSettings } from './settings';

export type Mode = 'draw' | 'passive';

const windows = new Map<number, BrowserWindow>();        // display.id -> ventana
const byWc = new Map<number, BrowserWindow>();           // webContents.id -> ventana

/** Historial de dibujos compartido por todas las pantallas. */
export const drawStore = new DrawStore((clientId, msg) => {
  const w = byWc.get(clientId);
  if (w && !w.isDestroyed()) w.webContents.send(IPC.drawSync, msg);
});
// La tinta que se desvanece se retira aquí (no en cada pantalla) para que todas queden iguales.
setInterval(() => {
  const s = getSettings();
  if (s.fadeInk) drawStore.prune(it => fadeAlpha(Date.now(), it.endedAt, s.fadeMs) <= 0);
}, 500);
let mode: Mode = 'passive';
let passThrough = false;
let settingsLock = false;   // ventana de Ajustes abierta: el overlay se comporta como "atravesar" y la barra se bloquea
const effectivePass = () => passThrough || settingsLock;
let modeListener: ((m: Mode) => void) | null = null;

export function onModeChange(cb: (m: Mode) => void) { modeListener = cb; }
export function getMode(): Mode { return mode; }
export function getPassThrough(): boolean { return effectivePass(); }

function place(win: BrowserWindow, d: Display) {
  // En Windows con monitores de distinto DPI, el primer setBounds puede usar el
  // escalado del monitor anterior; se aplica dos veces para fijar el tamaño correcto.
  win.setBounds(d.bounds);
  win.setBounds(d.bounds);
  if (!win.webContents.isLoading()) win.webContents.send(IPC.origin, { x: d.bounds.x, y: d.bounds.y });
}

function applyMode(win: BrowserWindow) {
  if (win.isDestroyed()) return;
  if (mode === 'draw' && !effectivePass()) win.setIgnoreMouseEvents(false);
  else { win.setIgnoreMouseEvents(true, { forward: true }); win.setContentProtection(false); } // sin lupa activa
  win.setAlwaysOnTop(true, 'screen-saver');
  if (!win.webContents.isLoading()) {
    win.webContents.send(IPC.setMode, mode);
    win.webContents.send(IPC.passThrough, effectivePass());
    win.webContents.send(IPC.lock, settingsLock);
  }
}

function createWindow(d: Display) {
  const win = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    transparent: true, frame: false, hasShadow: false, resizable: false,
    movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: true, show: false, backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
      sandbox: false, // el preload importa ../shared/types
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  place(win, d);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'), { query: { display: String(d.id) } });
  win.webContents.on('did-finish-load', () => {
    applyMode(win);
    win.webContents.send(IPC.origin, { x: d.bounds.x, y: d.bounds.y });
    drawStore.addClient(win.webContents.id);   // la pantalla recibe todo lo ya dibujado
  });
  byWc.set(win.webContents.id, win);
  win.once('ready-to-show', () => { place(win, d); win.showInactive(); applyMode(win); });
  // Si otra ventana (menú Inicio, barra de tareas...) le quita el primer plano, se vuelve a poner encima.
  win.on('blur', () => setTimeout(() => {
    if (!win.isDestroyed() && mode === 'draw' && !effectivePass()) { win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop(); }
  }, 80));
  const wcId = win.webContents.id;
  win.on('closed', () => { byWc.delete(wcId); drawStore.removeClient(wcId); if (windows.get(d.id) === win) windows.delete(d.id); });
  windows.set(d.id, win);
}

function sync() {
  const displays = screen.getAllDisplays();
  const ids = new Set(displays.map(d => d.id));
  for (const [id, win] of windows) {
    if (!ids.has(id)) { windows.delete(id); if (!win.isDestroyed()) win.destroy(); }
  }
  for (const d of displays) {
    const w = windows.get(d.id);
    if (!w || w.isDestroyed()) createWindow(d);
    else place(w, d);
  }
}

export function initOverlays() {
  sync();
  screen.on('display-added', () => { clearScreenCache(); sync(); });
  screen.on('display-removed', () => { clearScreenCache(); sync(); });
  screen.on('display-metrics-changed', () => { clearScreenCache(); sync(); });
}

export function setMode(m: Mode, fromRenderer = false) {
  if (m === mode && !fromRenderer) return;
  const changed = m !== mode;
  mode = m;
  if (changed) passThrough = false;
  for (const w of windows.values()) applyMode(w);
  if (mode === 'draw') {
    const cur = screen.getCursorScreenPoint();
    const w = windows.get(screen.getDisplayNearestPoint(cur).id);
    if (w && !w.isDestroyed()) w.focus();
  }
  if (changed) modeListener?.(mode);
}

/** Modo "atravesar": se ve todo, pero el mouse llega a las ventanas de abajo. Solo en modo dibujo. */
export function setPassThrough(v: boolean) {
  if (mode !== 'draw' || settingsLock || v === passThrough) return;
  passThrough = v;
  for (const w of windows.values()) applyMode(w);
  modeListener?.(mode);
}

/** En modo atravesar, el renderer deja de ignorar el mouse solo mientras está sobre la barra. */
export function setWindowIgnore(sender: Electron.WebContents, ignore: boolean) {
  if (mode !== 'draw' || !effectivePass()) return;
  const win = BrowserWindow.fromWebContents(sender);
  if (!win || win.isDestroyed()) return;
  if (ignore || settingsLock) win.setIgnoreMouseEvents(true, { forward: true });
  else win.setIgnoreMouseEvents(false);
}

/** Mientras la ventana de Ajustes está abierta: overlay en "atravesar" y barra bloqueada. */
export function setSettingsLock(v: boolean) {
  if (settingsLock === v) return;
  settingsLock = v;
  for (const w of windows.values()) applyMode(w);
  modeListener?.(mode);
}

export function toggleMode() { setMode(mode === 'draw' ? 'passive' : 'draw'); }

export function broadcast(channel: string) {
  for (const w of windows.values()) if (!w.isDestroyed()) w.webContents.send(channel);
}

/** Display (id de Electron) de la ventana overlay que envía el evento. */
export function senderDisplayId(sender: Electron.WebContents): number {
  const win = BrowserWindow.fromWebContents(sender);
  return (win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay()).id;
}

/** Ejecuta fn con todos los overlays invisibles (para que no salgan duplicados en la captura). */
export async function withOverlaysHidden<T>(fn: () => Promise<T>): Promise<T> {
  for (const w of windows.values()) w.setOpacity(0);
  try {
    await new Promise(r => setTimeout(r, 120));
    return await fn();
  } finally {
    for (const w of windows.values()) if (!w.isDestroyed()) w.setOpacity(1);
  }
}

export function broadcastExcept(wcId: number, channel: string, payload: unknown) {
  for (const w of windows.values()) if (!w.isDestroyed() && w.webContents.id !== wcId) w.webContents.send(channel, payload);
}

export function broadcastData(channel: string, payload: unknown) {
  for (const w of windows.values()) if (!w.isDestroyed()) w.webContents.send(channel, payload);
}

/**
 * Lupa en vivo: devuelve la fuente de captura de la pantalla de esta ventana y la EXCLUYE de la captura
 * (Windows 10 2004+: SetWindowDisplayAffinity/WDA_EXCLUDEFROMCAPTURE), para que la lupa no se vea a sí misma.
 * Mientras dura, los dibujos de ese monitor no salen en pantallas compartidas (Teams, Zoom...).
 */
export async function lensStart(sender: Electron.WebContents): Promise<{ id: string; width: number; height: number } | null> {
  const win = BrowserWindow.fromWebContents(sender);
  if (!win || win.isDestroyed()) return null;
  const found = await sourceForWindow(win);   // emparejamiento robusto pantalla <-> fuente (varios monitores)
  if (!found) return null;
  const d = displayOf(win);
  console.log(`[lupa] pantalla ${d.id} -> ${found.id} (${found.method})`);
  win.setContentProtection(true);
  await new Promise(r => setTimeout(r, 60)); // deja que Windows aplique la exclusión antes de capturar
  return { id: found.id, width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
}

export function lensStop(sender: Electron.WebContents) {
  const win = BrowserWindow.fromWebContents(sender);
  if (win && !win.isDestroyed()) win.setContentProtection(false);
}

// ---- Esc coordinado: primero cierra lo abierto (menú radial, lupa); si nadie lo usó, sale del modo dibujo ----
let escTimer: ReturnType<typeof setTimeout> | undefined;
let escHandled = false;
export function requestEscape() {
  escHandled = false;
  broadcast(IPC.escape);
  clearTimeout(escTimer);
  escTimer = setTimeout(() => { if (!escHandled) setMode('passive'); }, 90);
}
export function markEscapeHandled() { escHandled = true; }

// ---- Lupa entre pantallas: mientras se arrastra, main sigue el cursor global y le pasa la lupa a la pantalla donde esté ----
type Roam = { owner: BrowserWindow; dx: number; dy: number; z: number; d: number; timer: ReturnType<typeof setInterval> };
let roam: Roam | null = null;

export function lensDragStart(sender: Electron.WebContents, p: { dx: number; dy: number; z: number; d: number }) {
  lensDragEnd();
  if (!getSettings().lensAcrossScreens) return;
  const owner = BrowserWindow.fromWebContents(sender);
  if (!owner) return;
  const r: Roam = { owner, ...p, timer: setInterval(() => roamTick(), 16) };
  roam = r;
}

export function lensDragEnd() {
  if (roam) { clearInterval(roam.timer); roam = null; }
}

function roamTick() {
  const r = roam;
  if (!r) return;
  const g = screen.getCursorScreenPoint();
  const disp = screen.getDisplayNearestPoint(g);
  const win = windows.get(disp.id);
  if (!win || win.isDestroyed()) return;
  // posición del centro de la lupa en coordenadas de ESA pantalla
  const x = g.x - disp.bounds.x + r.dx, y = g.y - disp.bounds.y + r.dy;
  if (win === r.owner) { win.webContents.send(IPC.lensPos, { x, y }); return; }
  if (!r.owner.isDestroyed()) r.owner.webContents.send(IPC.lensRelease);
  r.owner = win;
  win.webContents.send(IPC.lensTake, { x, y, z: r.z, d: r.d });
}
