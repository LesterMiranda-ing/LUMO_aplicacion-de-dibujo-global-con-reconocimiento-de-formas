import type { Pt, Shape, Style } from '../shared/types';
import type { Item } from './history';
import { rectCorners } from './tools';

type Ctx = CanvasRenderingContext2D;

/** Opacidad por fade: 1 → 0 durante fadeMs tras terminar el trazo; 0 = eliminar. */
export function fadeAlpha(now: number, endedAt: number, fadeMs: number, holdFullMs = 0): number {
  const age = now - endedAt - holdFullMs;
  if (age <= 0) return 1;
  return Math.max(0, 1 - age / fadeMs);
}

function setup(ctx: Ctx, st: Style, alpha: number) {
  ctx.globalAlpha = st.opacity * alpha;
  ctx.strokeStyle = st.color;
  ctx.fillStyle = st.color;
  ctx.lineWidth = st.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/** Suavizado con curvas cuadráticas por puntos medios. */
export function smoothPath(ctx: Ctx, pts: { x: number; y: number }[]) {
  ctx.beginPath();
  if (!pts.length) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) { ctx.lineTo(pts[0].x + 0.01, pts[0].y); return; }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const l = pts[pts.length - 1];
  ctx.lineTo(l.x, l.y);
}

export function drawStroke(ctx: Ctx, points: Pt[], st: Style, alpha = 1) {
  ctx.save();
  setup(ctx, st, alpha);
  if (points.length < 2) {
    const p = points[0];
    if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, st.width / 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore(); return;
  }
  const varies = points.some(p => Math.abs(p.p - points[0].p) > 0.05);
  if (st.opacity < 1 || !varies) {
    smoothPath(ctx, points); ctx.stroke();
  } else {
    // ancho según presión: segmentos
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      ctx.lineWidth = st.width * (0.3 + 1.4 * (a.p + b.p) / 2);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawShape(ctx: Ctx, s: Shape, st: Style, alpha = 1) {
  ctx.save();
  setup(ctx, st, alpha);
  ctx.beginPath();
  switch (s.type) {
    case 'line': ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke(); break;
    case 'arrow': {
      ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke();
      const ang = Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x), h = s.headSize, spread = Math.PI / 7;
      ctx.beginPath();
      ctx.moveTo(s.b.x - h * Math.cos(ang - spread), s.b.y - h * Math.sin(ang - spread));
      ctx.lineTo(s.b.x, s.b.y);
      ctx.lineTo(s.b.x - h * Math.cos(ang + spread), s.b.y - h * Math.sin(ang + spread));
      ctx.stroke(); break;
    }
    case 'rect': {
      const c = rectCorners(s);
      ctx.moveTo(c[0].x, c[0].y); c.slice(1).forEach(p => ctx.lineTo(p.x, p.y)); ctx.closePath(); ctx.stroke(); break;
    }
    case 'ellipse':
      ctx.ellipse(s.cx, s.cy, Math.max(s.rx, 0.1), Math.max(s.ry, 0.1), s.angle, 0, Math.PI * 2); ctx.stroke(); break;
    case 'triangle':
      ctx.moveTo(s.pts[0].x, s.pts[0].y); ctx.lineTo(s.pts[1].x, s.pts[1].y); ctx.lineTo(s.pts[2].x, s.pts[2].y);
      ctx.closePath(); ctx.stroke(); break;
    case 'freehand': smoothPath(ctx, s.points); ctx.stroke(); break;
  }
  ctx.restore();
}

export function drawItem(ctx: Ctx, it: Item, alpha = 1) {
  if (it.shape) drawShape(ctx, it.shape, it.style, alpha);
  else if (it.points) drawStroke(ctx, it.points, it.style, alpha);
}
