// Emparejar cada ventana overlay con SU pantalla en desktopCapturer.
// En Windows con varios monitores `display_id` puede venir vacío o en otro orden (ver issue electron#42031),
// así que se prueba en capas: display_id -> eliminación -> marca de color visible en esa pantalla.
import { BrowserWindow, DesktopCapturerSource, clipboard, desktopCapturer, nativeImage, screen } from 'electron';
import { IPC } from '../shared/types';
import { physicalSize } from '../capture/pure';

const cache = new Map<number, string>(); // display.id -> source.id
export const clearScreenCache = () => cache.clear();
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export function displayOf(win: BrowserWindow) { return screen.getDisplayMatching(win.getBounds()); }

async function byMarker(win: BrowserWindow): Promise<string | null> {
  win.webContents.send(IPC.marker, true); // el overlay pinta la pantalla entera de magenta
  try {
    await wait(220);
    const thumbs = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 32, height: 32 } });
    for (const s of thumbs) {
      const sz = s.thumbnail.getSize(); const bmp = s.thumbnail.toBitmap();
      if (!bmp.length) continue;
      const i = ((sz.height >> 1) * sz.width + (sz.width >> 1)) * 4;
      const a = bmp[i], g = bmp[i + 1], b = bmp[i + 2];     // BGRA o RGBA: el magenta es simétrico (R=B alto, G bajo)
      if (a > 190 && b > 190 && g < 90) return s.id;
    }
  } finally { win.webContents.send(IPC.marker, false); }
  return null;
}

export type SourceMatch = { id: string; method: string };

export async function sourceForWindow(win: BrowserWindow): Promise<SourceMatch | null> {
  const d = displayOf(win);
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } });
  const ok = (id: string, method: string): SourceMatch => { cache.set(d.id, id); return { id, method }; };

  const cached = cache.get(d.id);
  if (cached && sources.some(s => s.id === cached)) return { id: cached, method: 'cache' };
  const exact = sources.find(s => s.display_id === String(d.id));
  if (exact) return ok(exact.id, 'display_id');
  if (sources.length === 1) return ok(sources[0].id, 'única');

  // eliminación: si solo queda una pantalla y una fuente sin emparejar, son la misma
  const displays = screen.getAllDisplays();
  const takenIds = new Set(displays.map(x => String(x.id)));
  const freeSources = sources.filter(s => !takenIds.has(s.display_id));
  const freeDisplays = displays.filter(x => !sources.some(s => s.display_id === String(x.id)));
  if (freeSources.length === 1 && freeDisplays.length === 1 && freeDisplays[0].id === d.id) return ok(freeSources[0].id, 'eliminación');

  const m = await byMarker(win);
  return m ? ok(m, 'marca') : null;
}

/** Captura una fuente concreta a resolución física. */
export async function captureSource(sourceId: string, d: Electron.Display): Promise<Buffer | null> {
  const target = physicalSize(d.size, d.scaleFactor);
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: target });
  const src = sources.find(s => s.id === sourceId);
  if (!src || src.thumbnail.isEmpty()) return null;
  const sz = src.thumbnail.getSize();
  const img = sz.width === target.width && sz.height === target.height ? src.thumbnail : src.thumbnail.resize(target);
  return img.toPNG();
}

/** Texto para diagnosticar problemas de varias pantallas. */
export async function describeScreens(): Promise<string> {
  const displays = screen.getAllDisplays().map(d => ({ id: d.id, bounds: d.bounds, scale: d.scaleFactor, primary: d.id === screen.getPrimaryDisplay().id }));
  const sources = (await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } })).map(s => ({ id: s.id, display_id: s.display_id, name: s.name }));
  return JSON.stringify({ electron: process.versions.electron, displays, sources, cache: [...cache.entries()] }, null, 2);
}
export async function copyDiagnostics() { clipboard.writeText(await describeScreens()); }
void nativeImage;
