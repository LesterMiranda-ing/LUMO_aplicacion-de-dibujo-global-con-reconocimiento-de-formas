import { DEFAULT_SETTINGS } from '../shared/types';
import type { Settings, Stroke, Tool, Shape, Style, Pt } from '../shared/types';
import { recognize } from '../recognizer/index';
import { History, Item } from './history';
import { HoldDetector, holdEnabled, snapOnRelease, recentStrokes } from './snap';
import { hitItems, styleFor, toPt } from './tools';
import { drawItem, drawShape, drawStroke, fadeAlpha } from './render';
import type { DrawOp, LiveMsg } from './ink';

const canvas = document.getElementById('ink') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
let settings: Settings = { ...DEFAULT_SETTINGS };
let tool: Tool = 'pen';
let mode: 'draw' | 'passive' = 'draw';
let passThrough = false;
let lensOn = false;
let seq = 0;

// Esta ventana es UNA pantalla de varias. Los dibujos viven en coordenadas GLOBALES (de todo el escritorio) y cada
// pantalla pinta la parte que le toca restando su origen. Por eso un trazo puede cruzar de un monitor a otro.
const displayId = Number(new URLSearchParams(location.search).get('display')) || 0;
let origin = { x: 0, y: 0 };
const newId = () => `${displayId}-${Date.now().toString(36)}-${seq++}`;
const now = () => Date.now();

// Estado compartido (lo manda main) + lo que aún no confirmó (para que no haya parpadeo ni retraso al soltar).
const hasMain = () => !!window.ink?.drawOp;
const cache = new Map<string, Item>();
let shared: Item[] = [];
const pending = new Map<string, Item>();   // mis trazos que main aún no confirmó
const hidden = new Set<string>();          // borrados/consumidos que main aún no confirmó
const live = new Map<string, LiveState>(); // trazos en curso en OTRAS pantallas
const fallback = new History();            // solo si no hay proceso main (pruebas en navegador)

type LiveState = { tool: Tool; style: Style; points: Pt[]; shape?: Shape };

function visibleItems(): Item[] {
  const base = hasMain() ? shared : [...fallback.items];
  const list = base.filter(i => !hidden.has(i.id));
  for (const p of pending.values()) if (!list.some(i => i.id === p.id)) list.push(p);
  return settings.drawAcrossScreens ? list : list.filter(i => i.home === undefined || i.home === displayId);
}

function dispatch(op: DrawOp) {
  if (hasMain()) { window.ink.drawOp!(op); return; }
  switch (op.k) {
    case 'add': fallback.add(op.item); break;
    case 'replace': fallback.replace(op.ids, op.item); break;
    case 'remove': fallback.remove(op.ids); break;
    case 'clear': fallback.clear(); break;
    case 'undo': fallback.undo(); break;
    case 'redo': fallback.redo(); break;
  }
  redraw();
}

type Active = {
  id: string; pointerId: number; stroke: Stroke; tool: Tool;
  hold: HoldDetector; snapped?: { shape: Shape; consumedIds: string[] }; shift: boolean;
  sentIdx: number; lastLive: number; style: Style;
};
let active: Active | null = null;
let holdTimer: number | undefined;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  redraw();
}

let raf = 0;
function redraw() {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; paint(); });
}
function paint() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.save();
  ctx.translate(-origin.x, -origin.y);
  const t = now();
  let fading = false;
  const items = visibleItems();
  for (const it of items) {
    let a = 1;
    if (settings.fadeInk) { a = fadeAlpha(t, it.endedAt, settings.fadeMs); fading = true; }
    if (a > 0) drawItem(ctx, it, a);
  }
  if (settings.drawAcrossScreens) {
    for (const l of live.values()) {
      if (l.shape) drawShape(ctx, l.shape, l.style); else drawStroke(ctx, l.points, l.style);
    }
  }
  if (active && active.tool !== 'eraser') {
    if (active.snapped) drawShape(ctx, active.snapped.shape, active.style);
    else drawStroke(ctx, active.stroke.points, active.style);
  }
  ctx.restore();
  if (fading && items.length) redraw();
  controller.onPaint?.();
}

function applyPointer() {
  const on = mode === 'draw' && !passThrough && !lensOn;
  canvas.style.pointerEvents = on ? 'auto' : 'none';
  canvas.style.cursor = on ? 'crosshair' : 'default';
}

function setMode(m: 'draw' | 'passive') {
  mode = m;
  applyPointer();
  if (m === 'passive') cancelActive();
}

function sendLive(a: Active, end = false) {
  if (!hasMain() || !settings.drawAcrossScreens || a.tool === 'eraser') return;
  if (end) { window.ink.drawLive?.({ id: a.id, end: true }); return; }
  const add = a.stroke.points.slice(a.sentIdx);
  a.sentIdx = a.stroke.points.length;
  window.ink.drawLive?.({ id: a.id, tool: a.tool, style: a.style, add, shape: a.snapped?.shape });
}

function cancelActive() {
  if (holdTimer) { clearInterval(holdTimer); holdTimer = undefined; }
  if (active) { active.hold.stop(); sendLive(active, true); }
  active = null;
  redraw();
}

function trySnap(a: Active): boolean {
  const recent = recentStrokes(visibleItems(), a.stroke);
  try {
    const r = recognize(recent, { sensitivity: settings.sensitivity });
    a.snapped = { shape: r.shape, consumedIds: r.consumedIds };
    return true;
  } catch { return false; }
}

const toGlobal = (p: Pt): Pt => ({ ...p, x: p.x + origin.x, y: p.y + origin.y });

canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'draw' || active || e.button > 0) return;
  canvas.setPointerCapture(e.pointerId);   // el trazo sigue llegando aunque el puntero salga de esta pantalla
  // lápiz: borrador con botón/extremo
  const t: Tool = (e.pointerType === 'pen' && (e.buttons & 32)) ? 'eraser' : tool;
  const p = toGlobal(toPt(e, now()));
  const hold = new HoldDetector(settings.holdMs, 3);
  hold.start(p.x, p.y, p.t);
  const id = newId();
  active = { id, pointerId: e.pointerId, stroke: { id, points: [p] }, tool: t, hold, shift: e.shiftKey, sentIdx: 0, lastLive: 0, style: styleFor(t, settings) };
  if (t === 'eraser') eraseAt(p.x, p.y);
  else if (holdEnabled(settings.snapMode, e.shiftKey, t)) {
    holdTimer = window.setInterval(() => {
      const a = active;
      if (!a || a.snapped) return;
      if (a.hold.tick(now()) && holdEnabled(settings.snapMode, a.shift, a.tool) && a.stroke.points.length > 2) {
        if (trySnap(a)) { sendLive(a); redraw(); }
      }
    }, 40);
  }
  redraw();
});

canvas.addEventListener('pointermove', (e) => {
  const a = active;
  if (!a || e.pointerId !== a.pointerId) return;
  a.shift = e.shiftKey;
  const evs = e.getCoalescedEvents?.() ?? [e];
  for (const ev of evs.length ? evs : [e]) {
    const p = toGlobal(toPt(ev, now()));
    if (a.tool === 'eraser') { eraseAt(p.x, p.y); continue; }
    if (a.snapped) continue;
    a.stroke.points.push(p);
    a.hold.move(p.x, p.y, p.t);
  }
  const t = now();
  if (t - a.lastLive > 30) { a.lastLive = t; sendLive(a); }   // las otras pantallas ven el trazo mientras avanza
  redraw();
});

function eraseAt(x: number, y: number) {
  const ids = hitItems(visibleItems(), x, y, settings.width * 2);
  if (!ids.length) return;
  ids.forEach(i => hidden.add(i));
  dispatch({ k: 'remove', ids });
  redraw();
}

function finish(e: PointerEvent) {
  const a = active;
  if (!a || e.pointerId !== a.pointerId) return;
  const style = a.style;
  if (holdTimer) { clearInterval(holdTimer); holdTimer = undefined; }
  a.hold.stop();
  if (a.tool === 'eraser') { sendLive(a, true); active = null; redraw(); return; }
  if (!a.snapped && a.stroke.points.length > 2 && snapOnRelease(settings.snapMode, e.shiftKey, a.tool)) trySnap(a);
  const item: Item = { id: a.id, tool: a.tool, style, endedAt: now(), home: displayId };
  if (a.snapped) {
    item.shape = a.snapped.shape;
    a.snapped.consumedIds.forEach(i => hidden.add(i));
    pending.set(item.id, item);
    dispatch({ k: 'replace', ids: a.snapped.consumedIds, item });
  } else {
    item.points = a.stroke.points;
    pending.set(item.id, item);
    dispatch({ k: 'add', item });
  }
  sendLive(a, true);
  active = null;
  redraw();
}
canvas.addEventListener('pointerup', finish);
canvas.addEventListener('pointercancel', (e) => { if (active && e.pointerId === active.pointerId) cancelActive(); });

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (e.ctrlKey && k === 'z') { dispatch({ k: e.shiftKey ? 'redo' : 'undo' }); }
  else if (e.ctrlKey && k === 'y') { dispatch({ k: 'redo' }); }
  else if (!e.ctrlKey && !e.altKey && !e.metaKey) {
    const m: Record<string, Tool> = { p: 'pen', h: 'highlighter', e: 'eraser', s: 'shapes' };
    if (m[k]) tool = m[k];
  }
});
window.addEventListener('resize', resize);

function onSync(msg: { order: string[]; add: Item[] }) {
  for (const it of msg.add) cache.set(it.id, it);
  shared = msg.order.map(id => cache.get(id)).filter((x): x is Item => !!x);
  const ids = new Set(msg.order);
  for (const id of [...pending.keys()]) if (ids.has(id)) pending.delete(id);
  for (const id of [...hidden]) if (!ids.has(id)) hidden.delete(id);
  for (const id of [...live.keys()]) if (ids.has(id)) live.delete(id);
  redraw();
}

function onLive(m: LiveMsg) {
  if (m.end) { live.delete(m.id); redraw(); return; }
  let l = live.get(m.id);
  if (!l) { l = { tool: (m.tool ?? 'pen') as Tool, style: m.style as Style, points: [] }; live.set(m.id, l); }
  if (m.add) l.points.push(...(m.add as Pt[]));
  if (m.shape) l.shape = m.shape as Shape;
  redraw();
}

(async () => {
  resize();
  const ink = window.ink;
  if (!ink) return;
  try { settings = { ...DEFAULT_SETTINGS, ...(await ink.getSettings()) }; } catch { /* defaults */ }
  ink.onOrigin?.((o) => { origin = o; redraw(); });
  ink.onDrawSync?.(onSync);
  ink.onDrawLive?.(onLive);
  ink.onMode((m) => {
    setMode(m);
    if (m === 'draw') ink.getSettings().then((s) => { settings = { ...settings, ...s }; }).catch(() => {});
  });
  ink.onPassThrough?.((v) => { passThrough = v; applyPointer(); if (v) cancelActive(); });
  ink.onSettings?.((s) => { settings = { ...settings, ...s }; redraw(); });
  setMode(mode);
})();

/** Control programático del canvas (lo usa la UI). */
export const controller = {
  /** La lupa se suscribe aquí para redibujar cuando cambian los dibujos (deshacer, borrar, desvanecer). */
  onPaint: null as (() => void) | null,
  /** Dibuja todos los trazos/figuras en un contexto con la transformación que se le haya puesto (coordenadas de ESTA pantalla). */
  drawInto(c: CanvasRenderingContext2D) {
    c.save();
    c.translate(-origin.x, -origin.y);
    const t = now();
    for (const it of visibleItems()) {
      const a = settings.fadeInk ? fadeAlpha(t, it.endedAt, settings.fadeMs) : 1;
      if (a > 0) drawItem(c, it, a);
    }
    c.restore();
  },
  setTool(t: Tool) { tool = t; },
  setStyle(s: Partial<Style>) {
    if (s.color) settings.color = s.color;
    if (s.width) settings.width = s.width;
  },
  undo() { dispatch({ k: 'undo' }); },
  redo() { dispatch({ k: 'redo' }); },
  clear() { dispatch({ k: 'clear' }); },
  getState() { return { tool, color: settings.color, width: settings.width }; },
  setLens(on: boolean) { lensOn = on; applyPointer(); if (on) cancelActive(); },
  dataUrl() { return canvas.toDataURL('image/png'); },
};
