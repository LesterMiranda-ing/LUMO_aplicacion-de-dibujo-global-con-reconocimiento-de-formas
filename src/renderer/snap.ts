import type { Pt, Settings, Stroke, Tool } from '../shared/types';
import type { Item } from './history';

/** Detecta "puntero quieto" (lógica pura; el reloj lo inyecta quien llama). */
export class HoldDetector {
  private ax = 0; private ay = 0; private since = 0; private fired = false; private active = false;
  constructor(public holdMs: number, public tolerance = 3) {}

  start(x: number, y: number, now: number) {
    this.ax = x; this.ay = y; this.since = now; this.fired = false; this.active = true;
  }
  move(x: number, y: number, now: number) {
    if (!this.active) return;
    if (Math.hypot(x - this.ax, y - this.ay) > this.tolerance) {
      this.ax = x; this.ay = y; this.since = now; this.fired = false;
    }
  }
  /** true una sola vez cuando se cumple holdMs quieto. */
  tick(now: number): boolean {
    if (!this.active || this.fired) return false;
    if (now - this.since >= this.holdMs) { this.fired = true; return true; }
    return false;
  }
  stop() { this.active = false; }
}

/** ¿Debe activarse el temporizador de mantener? Shift lo desactiva; con modo 'off' Shift fuerza al soltar. */
export function holdEnabled(mode: Settings['snapMode'], shift: boolean, tool: Tool): boolean {
  if (tool === 'eraser') return false;
  return mode === 'hold' && !shift;
}
/** ¿Enderezar al soltar (si no se hizo ya con hold)? */
export function snapOnRelease(mode: Settings['snapMode'], shift: boolean, tool: Tool): boolean {
  if (tool === 'eraser') return false;
  if (shift) return mode !== 'hold' ? mode === 'off' : false;
  return mode === 'auto' || tool === 'shapes';
}

/** Trazos recientes agrupables (≤ windowMs antes del inicio del actual) + el actual al final. */
export function recentStrokes(items: readonly Item[], current: Stroke, windowMs = 600, max = 4): Stroke[] {
  const t0 = current.points[0]?.t ?? 0;
  const prev: Stroke[] = [];
  for (let i = items.length - 1; i >= 0 && prev.length < max; i--) {
    const it = items[i];
    if (!it.points || it.tool === 'eraser') break;
    const last = it.points[it.points.length - 1];
    if (t0 - last.t > windowMs) break;
    prev.unshift({ id: it.id, points: it.points });
  }
  return [...prev, current];
}

export function pt(x: number, y: number, t: number, p: number): Pt { return { x, y, t, p }; }
