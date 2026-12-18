import { desktopCapturer, screen, clipboard, nativeImage, app, IpcMain } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { IPC } from '../shared/types';
import { captureFileName, uniqueFileName, physicalSize, overlayScale, dataUrlToBase64 } from './pure';

/** Captura todas las pantallas a resolución física (respeta scaleFactor). */
export async function captureScreens(): Promise<{ displayId: number; png: Buffer }[]> {
  const displays = screen.getAllDisplays();
  const max = displays.reduce(
    (m, d) => {
      const s = physicalSize(d.size, d.scaleFactor);
      return { width: Math.max(m.width, s.width), height: Math.max(m.height, s.height) };
    },
    { width: 1, height: 1 },
  );
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: max });
  const out: { displayId: number; png: Buffer }[] = [];
  for (const d of displays) {
    const src = sources.find(s => s.display_id === String(d.id)) ?? (displays.length === 1 ? sources[0] : undefined);
    if (!src || src.thumbnail.isEmpty()) continue;
    const target = physicalSize(d.size, d.scaleFactor);
    const sz = src.thumbnail.getSize();
    const img = sz.width === target.width && sz.height === target.height ? src.thumbnail : src.thumbnail.resize(target);
    out.push({ displayId: d.id, png: img.toPNG() });
  }
  return out;
}

/** Une la captura con el dibujo del overlay (data URL PNG con transparencia). Devuelve PNG. */
export async function compositeAnnotated(screenPng: Buffer, overlayCanvasDataUrl: string): Promise<Buffer> {
  const base = nativeImage.createFromBuffer(screenPng);
  const { width, height } = base.getSize();
  const overlayB64 = dataUrlToBase64(overlayCanvasDataUrl);
  const baseUrl = `data:image/png;base64,${screenPng.toString('base64')}`;
  const overlayUrl = `data:image/png;base64,${overlayB64}`;
  // Se compone en una ventana oculta con canvas (disponible en el proceso main de Electron).
  const { BrowserWindow } = await import('electron');
  const win = new BrowserWindow({ show: false, width: 100, height: 100, webPreferences: { offscreen: true, sandbox: true } });
  try {
    await win.loadURL('data:text/html,<html></html>');
    const script = `(async () => {
      const load = u => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
      const [a, b] = await Promise.all([load(${JSON.stringify(baseUrl)}), load(${JSON.stringify(overlayUrl)})]);
      const c = document.createElement('canvas'); c.width = ${width}; c.height = ${height};
      const g = c.getContext('2d');
      g.drawImage(a, 0, 0, ${width}, ${height});
      const sx = ${width} / b.width, sy = ${height} / b.height;
      g.drawImage(b, 0, 0, b.width * sx, b.height * sy);
      return c.toDataURL('image/png');
    })()`;
    const url: string = await win.webContents.executeJavaScript(script);
    return Buffer.from(dataUrlToBase64(url), 'base64');
  } finally {
    win.destroy();
  }
}

export function capturesDir(): string {
  return path.join(app.getPath('pictures'), 'InkOverlay');
}

/** Guarda el PNG en Imágenes/InkOverlay con nombre con fecha. Devuelve la ruta. */
export function savePng(png: Buffer, date = new Date()): string {
  const dir = capturesDir();
  fs.mkdirSync(dir, { recursive: true });
  const name = uniqueFileName(captureFileName(date), n => fs.existsSync(path.join(dir, n)));
  const file = path.join(dir, name);
  fs.writeFileSync(file, png);
  return file;
}

export type CaptureRequest = { overlayDataUrl: string; displayId?: number };
export type CaptureResult = { ok: boolean; path?: string; error?: string };

export function registerCaptureIpc(ipcMain: IpcMain): void {
  ipcMain.on(IPC.captureRequest, async (event, req: CaptureRequest) => {
    let result: CaptureResult;
    try {
      const shots = await captureScreens();
      const shot = shots.find(s => s.displayId === req?.displayId) ?? shots.find(s => s.displayId === screen.getPrimaryDisplay().id) ?? shots[0];
      if (!shot) throw new Error('No se pudo capturar la pantalla');
      const png = req?.overlayDataUrl ? await compositeAnnotated(shot.png, req.overlayDataUrl) : shot.png;
      const file = savePng(png);
      clipboard.writeImage(nativeImage.createFromBuffer(png));
      result = { ok: true, path: file };
    } catch (e) {
      result = { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
    if (!event.sender.isDestroyed()) event.sender.send(IPC.captureResult, result);
  });
}

export { overlayScale };
