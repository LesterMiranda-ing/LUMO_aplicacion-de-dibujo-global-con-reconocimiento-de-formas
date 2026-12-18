import type { Shape, Vec } from '../shared/types';
import {
  bboxDiag, clamp01, deflection, deg, dist, meanDistToPolygon, pathLength, segDist, simplify,
} from './geometry';

export type Candidate = { shape: Shape; confidence: number };

/** Trazo preprocesado (resampleado + suavizado). */
export type Prep = {
  pts: Vec[];
  diag: number;
  len: number;
  gap: number;
  /** 0..1: 1 = extremos juntos, 0 = abierto. */
  closedness: number;
};

export function prepare(rs: Vec[]): Prep {
  const len = pathLength(rs);
  const gap = dist(rs[0], rs[rs.length - 1]);
  return { pts: rs, diag: bboxDiag(rs), len, gap, closedness: clamp01(1 - gap / (0.18 * len)) };
}

// ---------- line ----------
export function detectLine(p: Prep): Candidate | null {
  const a = p.pts[0], b = p.pts[p.pts.length - 1];
  const chord = dist(a, b);
  if (chord < 12) return null;
  let dev = 0, sum = 0;
  for (const q of p.pts) { const d = segDist(q, a, b); dev = Math.max(dev, d); sum += d; }
  const v = simplify(p.pts, 0.05 * p.diag, false, 35);
  const ratio = pathLength(v) / chord; // >1 si hay giros / retrocesos
  const devScore = Math.min(clamp01(1 - sum / p.pts.length / chord / 0.06), clamp01(1 - dev / chord / 0.2));
  const ratioScore = clamp01(1 - (ratio - 1.08) / 0.2);
  return { shape: { type: 'line', a: { ...a }, b: { ...b }, confidence: 0 }, confidence: Math.min(devScore, ratioScore) };
}

// ---------- ellipse ----------
export function detectEllipse(p: Prep): Candidate | null {
  if (p.closedness <= 0 || p.diag < 12) return null;
  const pts = p.pts, n = pts.length;
  let cx = 0, cy = 0;
  for (const q of pts) { cx += q.x; cy += q.y; }
  cx /= n; cy /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const q of pts) { sxx += (q.x - cx) ** 2; syy += (q.y - cy) ** 2; sxy += (q.x - cx) * (q.y - cy); }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const c = Math.cos(th), s = Math.sin(th);
  let x4 = 0, y4 = 0, x2y2 = 0, x2 = 0, y2 = 0;
  const loc = pts.map((q) => {
    const dx = q.x - cx, dy = q.y - cy;
    const u = dx * c + dy * s, w = -dx * s + dy * c;
    x4 += u ** 4; y4 += w ** 4; x2y2 += u * u * w * w; x2 += u * u; y2 += w * w;
    return { u, w };
  });
  // Mínimos cuadrados de A·u² + B·w² = 1
  const det = x4 * y4 - x2y2 * x2y2;
  if (Math.abs(det) < 1e-9) return null;
  const A = (x2 * y4 - x2y2 * y2) / det;
  const B = (x4 * y2 - x2y2 * x2) / det;
  if (A <= 0 || B <= 0) return null;
  let rx = 1 / Math.sqrt(A), ry = 1 / Math.sqrt(B), angle = th;
  if (ry > rx) { [rx, ry] = [ry, rx]; angle += Math.PI / 2; }
  if (ry < 0.1 * rx) return null;
  // residuo radial normalizado
  let res = 0;
  for (const { u, w } of loc) res += Math.abs(Math.sqrt(A * u * u + B * w * w) - 1);
  res /= n;
  // barrido angular: debe dar ~1 vuelta, de forma monótona
  let net = 0, tot = 0, prev = Math.atan2(loc[0].w * Math.sqrt(B), loc[0].u * Math.sqrt(A));
  for (let i = 1; i < n; i++) {
    const a = Math.atan2(loc[i].w * Math.sqrt(B), loc[i].u * Math.sqrt(A));
    let d = a - prev;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    net += d; tot += Math.abs(d); prev = a;
  }
  if (Math.abs(net) < 0.85 * 2 * Math.PI || Math.abs(net) > 1.4 * 2 * Math.PI || tot > 1.3 * Math.abs(net)) return null;
  const conf = clamp01(1 - res / 0.17) * (0.7 + 0.3 * p.closedness);
  return { shape: { type: 'ellipse', cx, cy, rx, ry, angle: normAngle(angle), confidence: 0 }, confidence: conf };
}

function normAngle(a: number): number {
  while (a > Math.PI / 2) a -= Math.PI;
  while (a <= -Math.PI / 2) a += Math.PI;
  return a;
}

// ---------- polygons ----------
function polygonVertices(p: Prep): Vec[] | null {
  if (p.closedness <= 0 || p.diag < 12) return null;
  return simplify(p.pts, 0.04 * p.diag, true, 25);
}

export function detectRect(p: Prep): Candidate | null {
  const v = polygonVertices(p);
  if (!v || v.length !== 4) return null;
  const minSide = Math.min(...v.map((q, i) => dist(q, v[(i + 1) % 4])));
  if (minSide < 0.1 * p.diag) return null;
  // orientación: media circular de 4θ ponderada por longitud
  let sx = 0, sy = 0;
  for (let i = 0; i < 4; i++) {
    const a = v[i], b = v[(i + 1) % 4];
    const th = Math.atan2(b.y - a.y, b.x - a.x), l = dist(a, b);
    sx += l * Math.cos(4 * th); sy += l * Math.sin(4 * th);
  }
  let angle = Math.atan2(sy, sx) / 4;
  if (Math.abs(deg(angle)) < 4) angle = 0;
  const cx = v.reduce((s, q) => s + q.x, 0) / 4, cy = v.reduce((s, q) => s + q.y, 0) / 4;
  const c = Math.cos(angle), s = Math.sin(angle);
  const loc = v.map((q) => ({ u: (q.x - cx) * c + (q.y - cy) * s, w: -(q.x - cx) * s + (q.y - cy) * c }));
  const w = (2 * loc.reduce((t, q) => t + Math.abs(q.u), 0)) / 4;
  const h = (2 * loc.reduce((t, q) => t + Math.abs(q.w), 0)) / 4;
  if (w < 1 || h < 1) return null;
  // error de esquinas respecto al rectángulo ajustado
  let err = 0;
  for (const q of loc) err += Math.hypot(q.u - Math.sign(q.u || 1) * (w / 2), q.w - Math.sign(q.w || 1) * (h / 2));
  err /= 4 * Math.hypot(w, h);
  // todos los vértices deben ocupar cuadrantes distintos
  const quads = new Set(loc.map((q) => (q.u >= 0 ? 1 : 0) + (q.w >= 0 ? 2 : 0)));
  if (quads.size !== 4) return null;
  const fit = meanDistToPolygon(p.pts, v) / p.diag;
  const conf = Math.min(clamp01(1 - err / 0.14), clamp01(1 - fit / 0.05)) * (0.7 + 0.3 * p.closedness);
  return { shape: { type: 'rect', x: cx - w / 2, y: cy - h / 2, w, h, angle, confidence: 0 }, confidence: conf };
}

export function detectTriangle(p: Prep): Candidate | null {
  const v = polygonVertices(p);
  if (!v || v.length !== 3) return null;
  const minSide = Math.min(...v.map((q, i) => dist(q, v[(i + 1) % 3])));
  if (minSide < 0.15 * p.diag) return null;
  let minAng = 180;
  for (let i = 0; i < 3; i++) {
    const a = v[i], b = v[(i + 1) % 3], c = v[(i + 2) % 3];
    const ab = { x: a.x - b.x, y: a.y - b.y }, cb = { x: c.x - b.x, y: c.y - b.y };
    const cos = (ab.x * cb.x + ab.y * cb.y) / (Math.hypot(ab.x, ab.y) * Math.hypot(cb.x, cb.y));
    minAng = Math.min(minAng, deg(Math.acos(Math.max(-1, Math.min(1, cos)))));
  }
  if (minAng < 15) return null;
  const fit = meanDistToPolygon(p.pts, v) / p.diag;
  const conf = clamp01(1 - fit / 0.05) * (0.7 + 0.3 * p.closedness) * (0.85 + 0.15 * clamp01(minAng / 40));
  return { shape: { type: 'triangle', pts: [v[0], v[1], v[2]], confidence: 0 }, confidence: conf };
}

// ---------- arrow (un solo trazo: línea + gancho final) ----------
export function detectArrowSingle(p: Prep): Candidate | null {
  if (p.closedness > 0.5 || p.diag < 20) return null;
  const v = simplify(p.pts, 0.03 * p.diag, false, 20);
  if (v.length < 3) return null;
  const A = v[0], B = v[1];
  const shaft = dist(A, B);
  const total = pathLength(v);
  if (shaft < 0.4 * total) return null;
  let head = 0;
  for (let i = 2; i < v.length; i++) head = Math.max(head, dist(v[i], B));
  // primer vértice del gancho realmente separado de la punta (ignora ruido pegado a B)
  const far = v.slice(2).find((q) => dist(q, B) >= 0.4 * head) ?? v[2];
  const defl = deflection(A, B, far);
  if (defl < 118 || defl > 175) return null;
  const ratio = head / shaft;
  if (ratio < 0.06 || ratio > 0.6) return null;
  // el hueco entre el eje y el gancho debe ser estrecho (V, no un bucle)
  const penDefl = clamp01(Math.abs(defl - 145) / 40) * 0.15;
  const penRatio = ratio < 0.12 ? (0.12 - ratio) / 0.06 * 0.2 : ratio > 0.45 ? (ratio - 0.45) / 0.15 * 0.2 : 0;
  const conf = clamp01(0.88 - penDefl - penRatio);
  return {
    shape: { type: 'arrow', a: { ...A }, b: { ...B }, headSize: head, confidence: 0 },
    confidence: conf,
  };
}

// ---------- arrow (multi-trazo: línea previa + V corta) ----------
/** `line` es el trazo previo ya validado como línea; `vee` los puntos (resampleados) del último trazo. */
export function detectArrowVee(line: { a: Vec; b: Vec }, vee: Vec[]): Candidate | null {
  if (vee.length < 4) return null;
  const L = dist(line.a, line.b);
  const P = vee[0], R = vee[vee.length - 1];
  let Q = vee[0], qd = -1;
  for (const q of vee) {
    const d = segDist(q, P, R);
    if (d > qd) { qd = d; Q = q; }
  }
  const arm1 = dist(P, Q), arm2 = dist(Q, R);
  const arm = (arm1 + arm2) / 2;
  if (arm < 8 || arm > 0.6 * L || arm < 0.04 * L) return null;
  if (Math.min(arm1, arm2) < 0.5 * Math.max(arm1, arm2)) return null;
  // ángulo interior de la V
  const inner = 180 - deflection(P, Q, R);
  if (inner < 12 || inner > 125) return null;
  // brazos rectos
  let dev = 0;
  for (const q of vee) dev = Math.max(dev, Math.min(segDist(q, P, Q), segDist(q, Q, R)));
  if (dev > 0.2 * arm) return null;
  // la punta debe estar cerca de un extremo de la línea
  const dA = dist(Q, line.a), dB = dist(Q, line.b);
  const tip = dB <= dA ? line.b : line.a, tail = dB <= dA ? line.a : line.b;
  const dTip = Math.min(dA, dB);
  if (dTip > Math.min(0.25 * L, 1.2 * arm)) return null;
  // los brazos se abren hacia el interior de la línea
  const mid = { x: (P.x + R.x) / 2, y: (P.y + R.y) / 2 };
  const ux = mid.x - Q.x, uy = mid.y - Q.y, vx = tail.x - tip.x, vy = tail.y - tip.y;
  const cos = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1);
  if (cos < 0.5) return null;
  const q = 0.55 * clamp01(1 - dTip / Math.min(0.25 * L, 1.2 * arm)) + 0.25 * clamp01((cos - 0.5) / 0.4) +
    0.2 * clamp01(1 - dev / (0.2 * arm));
  return {
    shape: { type: 'arrow', a: { ...tail }, b: { ...tip }, headSize: arm, confidence: 0 },
    confidence: clamp01(0.7 + 0.3 * q),
  };
}

