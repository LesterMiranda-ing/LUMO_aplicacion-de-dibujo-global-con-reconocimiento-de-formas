import type { Pt, Settings, Shape, Style, Tool } from '../shared/types';
import type { Item } from './history';

export function styleFor(tool: Tool, s: Pick<Settings, 'color' | 'width'>): Style {
  switch (tool) {
    case 'highlighter': return { color: s.color, width: s.width * 4, opacity: 0.35 };
    case 'eraser': return { color: '#000', width: s.width * 4, opacity: 1 };
    default: return { color: s.color, width: s.width, opacity: 1 };
  }
}

/** Conversión PointerEvent -> Pt (presión del ratón 0.5 → 0.5; lápiz real). */
export function toPt(e: { clientX: number; clientY: number; pressure: number; pointerType?: string }, t: number): Pt {
  const p = e.pointerType === 'pen' ? e.pressure : (e.pressure > 0 ? e.pressure : 0.5);
  return { x: e.clientX, y: e.clientY, t, p };
}

function distSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const u = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
}
function polyDist(x: number, y: number, pts: { x: number; y: number }[], closed: boolean) {
  let d = Infinity;
  const n = pts.length;
  if (n === 1) return Math.hypot(x - pts[0].x, y - pts[0].y);
  for (let i = 0; i < n - (closed ? 0 : 1); i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    d = Math.min(d, distSeg(x, y, a.x, a.y, b.x, b.y));
  }
  return d;
}
function rot(x: number, y: number, cx: number, cy: number, ang: number) {
  const c = Math.cos(ang), s = Math.sin(ang), dx = x - cx, dy = y - cy;
  return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
}
export function rectCorners(s: Extract<Shape, { type: 'rect' }>) {
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
  return [[s.x, s.y], [s.x + s.w, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]]
    .map(([x, y]) => rot(x, y, cx, cy, s.angle));
}

/** Distancia del punto al contorno de la forma. */
export function shapeDistance(x: number, y: number, s: Shape): number {
  switch (s.type) {
    case 'line': case 'arrow': return distSeg(x, y, s.a.x, s.a.y, s.b.x, s.b.y);
    case 'rect': return polyDist(x, y, rectCorners(s), true);
    case 'triangle': return polyDist(x, y, s.pts, true);
    case 'freehand': return polyDist(x, y, s.points, false);
    case 'ellipse': {
      const q = rot(x, y, s.cx, s.cy, -s.angle);
      const rx = Math.max(s.rx, 1e-6), ry = Math.max(s.ry, 1e-6);
      // aproximación: distancia radial normalizada * radio medio
      const k = Math.hypot((q.x - s.cx) / rx, (q.y - s.cy) / ry);
      return Math.abs(k - 1) * Math.min(rx, ry);
    }
  }
}

export function itemHit(item: Item, x: number, y: number, radius: number): boolean {
  const r = radius + item.style.width / 2;
  if (item.shape) return shapeDistance(x, y, item.shape) <= r;
  if (item.points) return polyDist(x, y, item.points, false) <= r;
  return false;
}
export function hitItems(items: readonly Item[], x: number, y: number, radius: number): string[] {
  return items.filter(i => itemHit(i, x, y, radius)).map(i => i.id);
}
