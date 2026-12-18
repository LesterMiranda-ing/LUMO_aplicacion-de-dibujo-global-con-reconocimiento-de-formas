// Punto de entrada del overlay: canvas + barra de herramientas + paleta radial + lupa.
import { controller } from './canvas';
import { Lens } from './lens';
import { mountToolbar, mountRadial, validateSettings } from '../ui/index';
import type { UiApi } from '../ui/api';
import { DEFAULT_SETTINGS } from '../shared/types';
import type { Settings } from '../shared/types';

const root = document.getElementById('ui') as HTMLElement;

function toast(msg: string) {
  const t = document.createElement('div');
  t.className = 'ink-toast';
  t.textContent = msg;
  root.append(t);
  setTimeout(() => t.remove(), 3200);
}

let passing = false;
let locked = false;   // ventana de Ajustes abierta
const lens = new Lens();
lens.onClose = () => window.ink?.lensStop?.();
lens.drawInk = (c) => controller.drawInto(c);
controller.onPaint = () => lens.refresh();
// el canvas se pausa mientras la lupa está activa (y se reanuda al cerrarla)
document.addEventListener('ink:lens', (e) => controller.setLens(!!(e as CustomEvent<boolean>).detail));

let starting = false;
let takeSeq = 0;   // invalida arranques de lupa viejos si la lupa ya se fue a otra pantalla
type LensOpts = { x?: number; y?: number; z?: number; d?: number; silent?: boolean };
async function startLens(o: LensOpts = {}) {
  const ink = window.ink;
  if (!ink || starting || locked) return;
  starting = true;
  const seq = ++takeSeq;
  const stale = () => seq !== takeSeq;
  try {
    if (passing) ink.setPassThrough?.(false); // la lupa necesita el overlay activo
    const x = o.x ?? window.innerWidth / 2, y = o.y ?? window.innerHeight / 2;
    const opts = { z: o.z, d: o.d, silent: o.silent };
    // 1) En vivo: video de la pantalla (main excluye este overlay de la captura para evitar el efecto espejo).
    const info = await ink.lensStart?.();
    if (stale()) { ink.lensStop?.(); return; }
    if (info) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: info.id, maxWidth: info.width, maxHeight: info.height, maxFrameRate: 30 } },
        } as unknown as MediaStreamConstraints);
        if (stale()) { stream.getTracks().forEach((t) => t.stop()); ink.lensStop?.(); return; }
        lens.showStream(stream, x, y, opts);
        return;
      } catch (e) { console.error('Lupa en vivo no disponible', e); ink.lensStop?.(); }
    }
    // 2) Respaldo: foto congelada.
    const src = await ink.grabScreen?.();
    if (stale()) return;
    if (src) { lens.showImage(src, x, y, opts); toast('Lupa en modo congelado (la captura en vivo no está disponible)'); }
    else toast('No se pudo iniciar la lupa en esta pantalla. Bandeja > Copiar diagnóstico de pantallas');
  } catch { toast('No se pudo iniciar la lupa'); }
  finally { starting = false; }
}

// Lupa entre pantallas: main sigue el cursor mientras se arrastra y le pasa la lupa a la pantalla donde esté.
lens.onDragStart = (p) => window.ink?.lensDragStart?.(p);
lens.onDragEnd = () => window.ink?.lensDragEnd?.();
window.ink?.onLensPos?.((p) => lens.moveTo(p.x, p.y));
window.ink?.onLensRelease?.(() => { takeSeq++; lens.hide(); });
window.ink?.onLensTake?.((p) => {
  if (lens.active) { lens.moveTo(p.x, p.y); return; }
  lens.moveTo(p.x, p.y);              // se recuerda hasta que el video esté listo
  void startLens({ x: p.x, y: p.y, z: p.z, d: p.d, silent: true });
});

// Marca de color que main pide pintar un instante para identificar qué pantalla es esta (varios monitores).
const marker = document.createElement('div');
marker.style.cssText = 'position:fixed;inset:0;background:#ff00ff;z-index:99999;display:none;pointer-events:none';
document.body.append(marker);
window.ink?.onMarker?.((on) => { marker.style.display = on ? 'block' : 'none'; });

// Esc: primero cierra lo que esté abierto (menú radial, lupa); si no hay nada, main sale del modo dibujo.
window.ink?.onEscape?.(() => {
  const ev = new CustomEvent('ink:escape', { cancelable: true });
  document.dispatchEvent(ev);
  let handled = ev.defaultPrevented;
  if (!handled && lens.active) { lens.hide(); handled = true; }
  if (handled) window.ink?.escapeHandled?.();
});

const api: UiApi = {
  openSettings: () => window.ink?.openSettings?.(),
  toggleLens: () => { if (lens.active) lens.hide(); else void startLens(); },
  setTool: (t) => controller.setTool(t),
  setStyle: (s) => {
    controller.setStyle(s);
    const patch: Record<string, unknown> = {};
    if (s.color) patch.color = s.color;
    if (s.width) patch.width = s.width;
    if (Object.keys(patch).length) window.ink?.setSettings?.(patch).catch?.(() => {});
  },
  undo: () => controller.undo(),
  redo: () => controller.redo(),
  clear: () => controller.clear(),
  setPassThrough: (on) => window.ink?.setPassThrough?.(on),
  getState: () => controller.getState(),
  capture: () => {
    window.ink?.requestCapture?.(controller.dataUrl())
      .then((r) => toast(r.ok ? 'Captura copiada y guardada' : `Error: ${r.error ?? 'desconocido'}`))
      .catch(() => toast('Error al capturar'));
  },
};

// ---- Barra y menú radial: se construyen según los ajustes y se rehacen si el usuario los cambia ----
let unmount: (() => void)[] = [];
let uiKey = '';
function mountUi(s: Settings) {
  const key = JSON.stringify([s.toolbarItems, s.radialItems, s.palette]);
  if (key === uiKey) return;           // p. ej. solo cambió el color elegido: no hace falta reconstruir
  uiKey = key;
  const old = root.querySelector<HTMLElement>('.ink-toolbar');
  const pos = old ? { left: old.style.left, top: old.style.top, transform: old.style.transform } : null;
  unmount.forEach((u) => u());
  unmount = [
    mountToolbar(root, api, { items: s.toolbarItems, palette: s.palette }),
    mountRadial(root, api, { items: s.radialItems, palette: s.palette }),
  ];
  const bar = root.querySelector<HTMLElement>('.ink-toolbar');
  if (bar && pos?.left) { bar.style.left = pos.left; bar.style.top = pos.top; bar.style.transform = pos.transform; }
  // los botones nuevos arrancan sin estado: se les repite el actual
  document.dispatchEvent(new CustomEvent('ink:passthrough', { detail: passing }));
  document.dispatchEvent(new CustomEvent('ink:lens', { detail: lens.active }));
}

const show = (m: 'draw' | 'passive') => { root.style.display = m === 'draw' ? '' : 'none'; if (m !== 'draw') lens.hide(); };

// Modo atravesar: main manda el estado; mientras esté activo el overlay ignora el mouse
// salvo cuando el cursor está sobre la barra (o la paleta/aviso), para poder pulsar sus botones.
let ignoring: boolean | null = null;
const setIgnore = (v: boolean) => { if (ignoring !== v) { ignoring = v; window.ink?.setIgnore?.(v); } };

(async () => {
  let settings: Settings = { ...DEFAULT_SETTINGS };
  try { settings = validateSettings(await window.ink?.getSettings?.()).settings; } catch { /* defaults */ }
  mountUi(settings);
  show('draw');
  window.ink?.onMode(show);
  lens.cross = settings.lensAcrossScreens; lens.pixelated = settings.lensPixelated; lens.renderMode = settings.lensRender;
  window.ink?.onSettings?.((raw) => { const s = validateSettings(raw).settings; lens.cross = s.lensAcrossScreens; lens.pixelated = s.lensPixelated; lens.renderMode = s.lensRender; mountUi(s); });
  window.ink?.onLock?.((v) => {
    locked = v;
    document.body.classList.toggle('ink-locked', v);   // la barra se ve apagada y no responde
    if (v) lens.hide();
  });
  window.ink?.onPassThrough?.((v) => {
    passing = v; ignoring = null;
    if (v) lens.hide(); // en modo atravesar se ve la pantalla real
    document.dispatchEvent(new CustomEvent('ink:passthrough', { detail: v }));
  });
})();

document.addEventListener('mousemove', (e) => {
  if (!passing || locked) return;
  const over = (e.target as Element | null)?.closest?.('.ink-toolbar, .ink-radial, .ink-toast');
  setIgnore(!over);
});

// Solo para pruebas: ?debug en la URL expone la lupa.
if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __lens: Lens }).__lens = lens;
