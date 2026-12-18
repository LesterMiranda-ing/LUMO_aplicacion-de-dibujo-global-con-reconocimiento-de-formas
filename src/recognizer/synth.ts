import type { Pt, Stroke } from '../shared/types';

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

type V = { x: number; y: number };

/** Convierte una ruta ideal en puntos de ratón: muestreo irregular + jitter + tiempos. */
export function toStroke(id: string, path: V[], r: () => number, jitter: number, t0 = 0, stepPx = 5): Stroke {
  const pts: Pt[] = [];
  let t = t0;
  const push = (x: number, y: number) => {
    pts.push({ x: x + gauss(r) * jitter, y: y + gauss(r) * jitter, t, p: 0.5 });
    t += 6 + r() * 6;
  };
  push(path[0].x, path[0].y);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    let s = 0;
    while (s < d) {
      s += stepPx * (0.5 + r() * 1.0);
      const f = Math.min(1, s / d);
      push(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
    }
  }
  return { id, points: pts };
}

const rot = (p: V, a: number): V => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });

export function lineS(r: () => number, jitter = 1.5): Stroke {
  const a = { x: 100 + r() * 300, y: 100 + r() * 300 };
  const ang = r() * Math.PI * 2, len = 120 + r() * 300;
  const bow = (r() - 0.5) * 0.03 * len; // ligera curvatura de mano
  const path: V[] = [];
  for (let i = 0; i <= 40; i++) {
    const f = i / 40;
    const o = Math.sin(Math.PI * f) * bow;
    path.push({ x: a.x + Math.cos(ang) * len * f - Math.sin(ang) * o, y: a.y + Math.sin(ang) * len * f + Math.cos(ang) * o });
  }
  return toStroke('line', path, r, jitter);
}

export function ellipseS(r: () => number, jitter = 1.5): Stroke {
  const rx = 40 + r() * 140, ry = rx * (r() < 0.3 ? 1 : 0.5 + r() * 0.5), ang = r() * Math.PI;
  const c = { x: 300 + r() * 200, y: 300 + r() * 200 };
  const start = r() * Math.PI * 2, dir = r() < 0.5 ? 1 : -1;
  const sweep = Math.PI * 2 * (0.97 + r() * 0.1); // 97%..107%: gap u overshoot
  const wob = 0.04 * r(), ph = r() * 6;
  const path: V[] = [];
  for (let i = 0; i <= 90; i++) {
    const th = start + dir * sweep * (i / 90);
    const k = 1 + wob * Math.sin(2 * th + ph);
    const p = rot({ x: rx * k * Math.cos(th), y: ry * k * Math.sin(th) }, ang);
    path.push({ x: c.x + p.x, y: c.y + p.y });
  }
  return toStroke('ellipse', path, r, jitter);
}

function polygonPath(verts: V[], r: () => number, closeGap: number): V[] {
  const n = verts.length;
  const per = verts.map((v, i) => Math.hypot(verts[(i + 1) % n].x - v.x, verts[(i + 1) % n].y - v.y));
  const total = per.reduce((a, b) => a + b, 0);
  const start = r() < 0.5 ? 0 : r() * total; // a veces empieza en una esquina, a veces a mitad de lado
  const target = total * (1 - closeGap);
  const out: V[] = [];
  const at = (s: number): V => {
    s = ((s % total) + total) % total;
    for (let i = 0; i < n; i++) {
      if (s <= per[i]) {
        const a = verts[i], b = verts[(i + 1) % n], f = s / per[i];
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      }
      s -= per[i];
    }
    return verts[0];
  };
  // incluir esquinas exactas para que el muestreo no las "corte"
  const marks: number[] = [];
  let acc = 0;
  for (let i = 0; i < n; i++) { marks.push(acc); acc += per[i]; }
  const ss = new Set<number>([0, target]);
  for (const m of marks) { const d = (((m - start) % total) + total) % total; if (d < target) ss.add(d); }
  [...ss].sort((a, b) => a - b).forEach((d) => out.push(at(start + d)));
  return out;
}

export function rectS(r: () => number, jitter = 1.5): Stroke {
  const w = 80 + r() * 260, h = 60 + r() * 200, ang = r() < 0.4 ? 0 : (r() - 0.5) * Math.PI * 0.9;
  const c = { x: 300 + r() * 200, y: 300 + r() * 200 };
  const base = [{ x: -w / 2, y: -h / 2 }, { x: w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 }, { x: -w / 2, y: h / 2 }];
  // pequeña imperfección de mano en las esquinas
  const verts = base.map((p) => { const q = rot(p, ang); return { x: c.x + q.x + (r() - 0.5) * 0.04 * w, y: c.y + q.y + (r() - 0.5) * 0.04 * h }; });
  if (r() < 0.5) verts.reverse();
  return toStroke('rect', polygonPath(verts, r, r() * 0.06), r, jitter);
}

export function triangleS(r: () => number, jitter = 1.5): Stroke {
  const c = { x: 300 + r() * 200, y: 300 + r() * 200 }, R = 70 + r() * 130, a0 = r() * Math.PI * 2;
  const angs = [0, 1, 2].map((i) => a0 + (i * 2 * Math.PI) / 3 + (r() - 0.5) * 0.7);
  const verts = angs.map((a, i) => ({ x: c.x + R * (0.7 + 0.3 * ((i + 1) % 2 ? 1 : r())) * Math.cos(a), y: c.y + R * (0.7 + 0.3 * r()) * Math.sin(a) }));
  if (r() < 0.5) verts.reverse();
  return toStroke('triangle', polygonPath(verts, r, r() * 0.06), r, jitter);
}

/** Flecha en un solo trazo: eje + gancho (una o dos aletas). */
export function arrowSingleS(r: () => number, jitter = 1.5, twoBarbs = r() < 0.5): Stroke {
  const a = { x: 100 + r() * 200, y: 100 + r() * 200 };
  const ang = r() * Math.PI * 2, len = 150 + r() * 250, hs = len * (0.15 + r() * 0.15);
  const spread = ((22 + r() * 18) * Math.PI) / 180;
  const b = { x: a.x + Math.cos(ang) * len, y: a.y + Math.sin(ang) * len };
  const back = ang + Math.PI;
  const c1 = { x: b.x + Math.cos(back + spread) * hs, y: b.y + Math.sin(back + spread) * hs };
  const c2 = { x: b.x + Math.cos(back - spread) * hs, y: b.y + Math.sin(back - spread) * hs };
  const path = twoBarbs ? [a, b, c1, b, c2] : [a, b, c1];
  return toStroke('arrow1', path, r, jitter, 0, 5);
}

/** Flecha multi-trazo: devuelve [línea, V]; la V empieza `gapMs` después de la línea. */
export function arrowMultiS(r: () => number, jitter = 1.5, gapMs = 250): Stroke[] {
  const a = { x: 100 + r() * 200, y: 100 + r() * 200 };
  const ang = r() * Math.PI * 2, len = 150 + r() * 250, hs = len * (0.15 + r() * 0.15);
  const spread = ((22 + r() * 18) * Math.PI) / 180;
  const b = { x: a.x + Math.cos(ang) * len, y: a.y + Math.sin(ang) * len };
  const back = ang + Math.PI;
  const c1 = { x: b.x + Math.cos(back + spread) * hs, y: b.y + Math.sin(back + spread) * hs };
  const c2 = { x: b.x + Math.cos(back - spread) * hs, y: b.y + Math.sin(back - spread) * hs };
  const tipOff = { x: (r() - 0.5) * hs * 0.5, y: (r() - 0.5) * hs * 0.5 };
  const line = toStroke('arrowLine', [a, b], r, jitter, 1000);
  const t1 = line.points[line.points.length - 1].t + gapMs;
  const bt = { x: b.x + tipOff.x, y: b.y + tipOff.y };
  const vee = toStroke('arrowVee', [c1, bt, c2].map((p, i) => (i === 1 ? p : { x: p.x + tipOff.x, y: p.y + tipOff.y })), r, jitter, t1, 4);
  return [line, vee];
}

/** Garabatos y trazos que NO deben convertirse en forma. */
export function scribbleS(r: () => number, jitter = 1.5, kind = Math.floor(r() * 5)): Stroke {
  const path: V[] = [];
  const c = { x: 300, y: 300 };
  if (kind === 0) { // zigzag
    const n = 6 + Math.floor(r() * 8);
    for (let i = 0; i < n; i++) path.push({ x: c.x + i * (20 + r() * 15), y: c.y + (i % 2 ? 1 : -1) * (30 + r() * 60) });
  } else if (kind === 1) { // ondas / escritura
    for (let i = 0; i <= 80; i++) path.push({ x: c.x + i * 4, y: c.y + Math.sin(i / 5 + r() * 0.2) * 40 + Math.sin(i / 11) * 30 });
  } else if (kind === 2) { // caminata aleatoria suave
    let x = c.x, y = c.y, a = r() * 6;
    for (let i = 0; i < 60; i++) { a += (r() - 0.5) * 2.2; x += Math.cos(a) * 14; y += Math.sin(a) * 14; path.push({ x, y }); }
  } else if (kind === 3) { // arco abierto (C)
    const R = 80 + r() * 60, s = r() * 6, sw = Math.PI * (0.8 + r() * 0.5);
    for (let i = 0; i <= 50; i++) path.push({ x: c.x + R * Math.cos(s + (sw * i) / 50), y: c.y + R * Math.sin(s + (sw * i) / 50) });
  } else { // espiral
    for (let i = 0; i <= 90; i++) { const th = i / 9, R = 10 + i * 1.6; path.push({ x: c.x + R * Math.cos(th), y: c.y + R * Math.sin(th) }); }
  }
  return toStroke('scribble', path, r, jitter);
}

/** Ruido de mano alzada tipo "S" / "L" / "W" / punto. */
export function handS(r: () => number, kind: number, jitter = 1.5): Stroke {
  const path: V[] = [];
  if (kind === 0) for (let i = 0; i <= 40; i++) path.push({ x: 200 + 60 * Math.sin(i / 6), y: 200 + i * 5 }); // S vertical
  else if (kind === 1) path.push({ x: 200, y: 200 }, { x: 200, y: 340 }, { x: 330, y: 340 }); // L
  else if (kind === 2) path.push({ x: 200, y: 200 }, { x: 230, y: 330 }, { x: 270, y: 220 }, { x: 310, y: 330 }, { x: 340, y: 200 }); // W
  else path.push({ x: 200, y: 200 }, { x: 203, y: 202 }); // punto
  return toStroke('hand', path, r, jitter);
}
