import { contextBridge, ipcRenderer } from 'electron';
import { IPC, Settings } from '../shared/types';

export type Mode = 'draw' | 'passive';

const on = (ch: string, cb: (...a: any[]) => void) => {
  const h = (_e: unknown, ...a: any[]) => cb(...a);
  ipcRenderer.on(ch, h);
  return () => { ipcRenderer.removeListener(ch, h); };
};

const api = {
  onMode: (cb: (mode: Mode) => void) => on(IPC.setMode, cb),
  setMode: (mode: Mode) => ipcRenderer.send(IPC.modeChanged, mode),
  onClear: (cb: () => void) => on(IPC.clearAll, () => cb()),
  onUndo: (cb: () => void) => on(IPC.undo, () => cb()),
  onRedo: (cb: () => void) => on(IPC.redo, () => cb()),
  setPassThrough: (v: boolean) => ipcRenderer.send(IPC.passThrough, v),
  onPassThrough: (cb: (v: boolean) => void) => on(IPC.passThrough, cb),
  setIgnore: (v: boolean) => ipcRenderer.send(IPC.setIgnore, v),
  lensStart: (): Promise<{ id: string; width: number; height: number } | null> => ipcRenderer.invoke(IPC.lensStart),
  lensStop: () => ipcRenderer.send(IPC.lensStop),
  onSettings: (cb: (s: Settings) => void) => on(IPC.settingsChanged, cb),
  openSettings: () => ipcRenderer.send(IPC.openSettings),
  onEscape: (cb: () => void) => on(IPC.escape, () => cb()),
  escapeHandled: () => ipcRenderer.send(IPC.escapeHandled),
  onMarker: (cb: (on: boolean) => void) => on(IPC.marker, cb),
  drawOp: (op: unknown) => ipcRenderer.send(IPC.drawOp, op),
  onDrawSync: (cb: (m: { order: string[]; add: unknown[] }) => void) => on(IPC.drawSync, cb),
  drawLive: (msg: unknown) => ipcRenderer.send(IPC.drawLive, msg),
  onDrawLive: (cb: (m: unknown) => void) => on(IPC.drawLive, cb),
  onOrigin: (cb: (o: { x: number; y: number }) => void) => on(IPC.origin, cb),
  onLock: (cb: (locked: boolean) => void) => on(IPC.lock, cb),
  lensDragStart: (p: { dx: number; dy: number; z: number; d: number }) => ipcRenderer.send(IPC.lensDragStart, p),
  lensDragEnd: () => ipcRenderer.send(IPC.lensDragEnd),
  onLensTake: (cb: (p: { x: number; y: number; z: number; d: number }) => void) => on(IPC.lensTake, cb),
  onLensPos: (cb: (p: { x: number; y: number }) => void) => on(IPC.lensPos, cb),
  onLensRelease: (cb: () => void) => on(IPC.lensRelease, () => cb()),
  grabScreen: (): Promise<string | null> => ipcRenderer.invoke(IPC.grabScreen),
  getSettings: (): Promise<Settings> => ipcRenderer.invoke(IPC.settingsGet),
  setSettings: (s: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke(IPC.settingsSet, s),
  /** Captura la pantalla con el dibujo (dataURL PNG del canvas) -> guarda y copia al portapapeles. */
  requestCapture: (overlayDataUrl: string): Promise<{ ok: boolean; path?: string; error?: string }> =>
    ipcRenderer.invoke(IPC.captureRequest, { overlayDataUrl }),
};

export type InkApi = typeof api;
contextBridge.exposeInMainWorld('ink', api);
