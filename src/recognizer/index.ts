import type { Pt, RecognizeFn, RecognizeResult, Shape, Stroke, Vec } from '../shared/types';
import { clamp01, resample, smooth } from './geometry';
import {
  Candidate, detectArrowSingle, detectArrowVee, detectEllipse, detectLine, detectRect, detectTriangle, prepare,
} from './shapes';

const N = 64;
const ARROW_WINDOW_MS = 600;

/** Umbral de confianza: más sensibilidad => se acepta con menos confianza (0.5 => 0.5). */
export function thresholdFor(sensitivity?: number): number {
  const s = clamp01(typeof sensitivity === 'number' && isFinite(sensitivity) ? sensitivity : 0.5);
  return 0.7 - 0.4 * s;
}

const toVec = (pts: Pt[]): Vec[] => pts.map((p) => ({ x: p.x, y: p.y }));
const withConf = (c: Candidate): Shape => ({ ...c.shape, confidence: Math.round(c.confidence * 1000) / 1000 }) as Shape;

function freehand(points: Pt[], best: number): RecognizeResult['shape'] {
  return { type: 'freehand', points: toVec(points), confidence: clamp01(1 - best) };
}

export const recognize: RecognizeFn = (strokes: Stroke[], opts) => {
  const thr = thresholdFor(opts?.sensitivity);
  const last = strokes[strokes.length - 1];
  if (!last || last.points.length < 2) return { shape: freehand(last?.points ?? [], 0), consumedIds: [] };

  const rs = resample(toVec(last.points), N);
  if (rs.length < N) return { shape: freehand(last.points, 0), consumedIds: [] };
  const prep = prepare(smooth(rs, 2));

  // (b) flecha multi-trazo: línea previa + "V" corta en < 600 ms
  const prev = strokes.length >= 2 ? strokes[strokes.length - 2] : undefined;
  if (prev && prev.points.length >= 2 && last.points.length >= 3) {
    const gap = last.points[0].t - prev.points[prev.points.length - 1].t;
    if (gap >= -50 && gap < ARROW_WINDOW_MS) {
      const prs = resample(toVec(prev.points), N);
      if (prs.length === N) {
        const pp = prepare(smooth(prs, 2));
        const line = detectLine(pp);
        if (line && line.confidence >= Math.max(thr, 0.5) && line.shape.type === 'line') {
          const vee = detectArrowVee({ a: line.shape.a, b: line.shape.b }, resample(toVec(last.points), 32));
          if (vee && vee.confidence >= thr) {
            return { shape: withConf({ shape: vee.shape, confidence: Math.min(vee.confidence, line.confidence + 0.3) }), consumedIds: [prev.id] };
          }
        }
      }
    }
  }

  // (a) y formas de un solo trazo
  const cands = [detectArrowSingle(prep), detectLine(prep), detectRect(prep), detectTriangle(prep), detectEllipse(prep)]
    .filter((c): c is Candidate => !!c)
    .sort((a, b) => b.confidence - a.confidence);
  const best = cands[0];
  if (best && best.confidence >= thr) return { shape: withConf(best), consumedIds: [] };
  return { shape: freehand(last.points, best?.confidence ?? 0), consumedIds: [] };
};

export default recognize;
