import type { Vec } from '../shared/types';

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const dist = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
export const deg = (rad: number): number => (rad * 180) / Math.PI;

export function pathLength(pts: Vec[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i]);
  return l;
}

export function bboxDiag(pts: Vec[]): number {
  if (!pts.length) return 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.x > x1) x1 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.y > y1) y1 = p.y;
  }
  return Math.hypot(x1 - x0, y1 - y0);
}

/** Remueve puntos consecutivos casi idénticos. */
export function dedupe(pts: Vec[]): Vec[] {
  const out: Vec[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || dist(last, p) > 1e-6) out.push({ x: p.x, y: p.y });
  }
  return out;
}

/** Resampleo a n puntos equidistantes a lo largo de la longitud de arco. */
export function resample(input: Vec[], n: number): Vec[] {
  const pts = dedupe(input);
  if (pts.length < 2) return pts;
  const total = pathLength(pts);
  if (total <= 0) return pts;
  const step = total / (n - 1);
  const out: Vec[] = [{ ...pts[0] }];
  let acc = 0;
  let prev = pts[0];
  for (let i = 1; i < pts.length; ) {
    const cur = pts[i];
    const d = dist(prev, cur);
    if (acc + d >= step && d > 0) {
      const f = (step - acc) / d;
      const q = { x: prev.x + (cur.x - prev.x) * f, y: prev.y + (cur.y - prev.y) * f };
      out.push(q);
      prev = q;
      acc = 0;
    } else {
      acc += d;
      prev = cur;
      i++;
    }
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  if (out.length > n) out.length = n;
  out[n - 1] = { ...pts[pts.length - 1] };
  return out;
}

/** Suavizado de 3 puntos (extremos fijos). */
export function smooth(pts: Vec[], passes = 1): Vec[] {
  let cur = pts;
  for (let k = 0; k < passes; k++) {
    cur = cur.map((p, i) =>
      i === 0 || i === cur.length - 1
        ? p
        : { x: (cur[i - 1].x + 2 * p.x + cur[i + 1].x) / 4, y: (cur[i - 1].y + 2 * p.y + cur[i + 1].y) / 4 },
    );
  }
  return cur;
}

function perpDist(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l = Math.hypot(dx, dy);
  if (l === 0) return dist(p, a);
  return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / l;
}

/** Distancia de un punto a un segmento. */
export function segDist(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Ramer-Douglas-Peucker; devuelve índices conservados. */
export function rdp(pts: Vec[], eps: number): number[] {
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack: Array<[number, number]> = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = perpDist(pts[i], pts[s], pts[e]);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (idx >= 0 && maxD > eps) {
      keep[idx] = true;
      stack.push([s, idx], [idx, e]);
    }
  }
  const out: number[] = [];
  keep.forEach((k, i) => k && out.push(i));
  return out;
}

/** Ángulo de desvío (0 = recto, 180 = reversa) en grados en b, viniendo de a hacia c. */
export function deflection(a: Vec, b: Vec, c: Vec): number {
  const x1 = b.x - a.x, y1 = b.y - a.y, x2 = c.x - b.x, y2 = c.y - b.y;
  const l = Math.hypot(x1, y1) * Math.hypot(x2, y2);
  if (l === 0) return 0;
  const cos = Math.max(-1, Math.min(1, (x1 * x2 + y1 * y2) / l));
  return deg(Math.acos(cos));
}

/**
 * Simplifica la polilínea. Cerrada: devuelve vértices cíclicos (sin duplicar el cierre).
 * En ambos casos elimina vértices con giro < minTurn (ruido / punto de inicio en mitad de un lado).
 */
export function simplify(pts: Vec[], eps: number, closed: boolean, minTurn = 25): Vec[] {
  let v = rdp(pts, eps).map((i) => pts[i]);
  const n = (i: number, len: number) => (i + len) % len;
  const minDist = 0.14 * bboxDiag(pts);
  for (let guard = 0; guard < 50; guard++) {
    // 1) quitar vértices casi rectos
    for (;;) {
      if (v.length <= (closed ? 3 : 2)) break;
      let worst = -1, worstTurn = Infinity;
      const from = closed ? 0 : 1, to = closed ? v.length : v.length - 1;
      for (let i = from; i < to; i++) {
        const t = deflection(v[n(i - 1, v.length)], v[i], v[n(i + 1, v.length)]);
        if (t < worstTurn) { worstTurn = t; worst = i; }
      }
      if (worst < 0 || worstTurn >= minTurn) break;
      v = v.filter((_, i) => i !== worst);
    }
    // 2) fusionar esquinas redondeadas (solo polígonos cerrados)
    if (!closed) break;
    const m = mergeOnce(v, minDist);
    if (!m) break;
    v = m;
  }
  return v;
}

/** Fusiona el par de vértices cíclicos más cercano (si < minDist) en la intersección de sus lados vecinos. */
function mergeOnce(v: Vec[], minDist: number): Vec[] | null {
  if (v.length <= 3) return null;
  let bi = -1, bd = Infinity;
  for (let i = 0; i < v.length; i++) {
    const d = dist(v[i], v[(i + 1) % v.length]);
    if (d < bd) { bd = d; bi = i; }
  }
  if (bd >= minDist) return null;
  const n = v.length;
  const p0 = v[(bi - 1 + n) % n], a = v[bi], b = v[(bi + 1) % n], p1 = v[(bi + 2) % n];
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const m = intersect(p0, a, b, p1);
  const merged = m && dist(m, mid) < 3 * minDist ? m : mid;
  const out: Vec[] = [];
  for (let k = 0; k < n; k++) {
    if (k === bi) out.push(merged);
    else if (k !== (bi + 1) % n) out.push(v[k]);
  }
  return out;
}

function intersect(a: Vec, b: Vec, c: Vec, d: Vec): Vec | null {
  const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  return { x: a.x + t * r.x, y: a.y + t * r.y };
}

/** Distancia media de los puntos al contorno de un polígono cerrado. */
export function meanDistToPolygon(pts: Vec[], poly: Vec[]): number {
  let s = 0;
  for (const p of pts) {
    let m = Infinity;
    for (let i = 0; i < poly.length; i++) m = Math.min(m, segDist(p, poly[i], poly[(i + 1) % poly.length]));
    s += m;
  }
  return s / pts.length;
}

/** Distancia media de los puntos a una polilínea abierta. */
export function meanDistToPolyline(pts: Vec[], line: Vec[]): number {
  let s = 0;
  for (const p of pts) {
    let m = Infinity;
    for (let i = 0; i + 1 < line.length; i++) m = Math.min(m, segDist(p, line[i], line[i + 1]));
    s += m;
  }
  return s / pts.length;
}

