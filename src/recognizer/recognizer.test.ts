import { describe, expect, it } from 'vitest';
import type { Stroke } from '../shared/types';
import { recognize } from './index';
import { arrowMultiS, arrowSingleS, ellipseS, handS, lineS, rectS, rng, scribbleS, triangleS } from './synth';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

function accuracy(label: string, expected: string, gen: (r: () => number) => Stroke[], jitter?: number, min = 0.95) {
  let ok = 0;
  const bad: string[] = [];
  for (const s of SEEDS) {
    const strokes = gen(rng(s * 7919));
    const res = recognize(strokes);
    if (res.shape.type === expected) ok++;
    else bad.push(`seed ${s}: ${res.shape.type} (${res.shape.confidence})`);
  }
  const acc = ok / SEEDS.length;
  // eslint-disable-next-line no-console
  console.log(`[accuracy] ${label}: ${(acc * 100).toFixed(1)}%${bad.length ? '  fallos: ' + bad.slice(0, 5).join('; ') : ''}`);
  expect(acc).toBeGreaterThanOrEqual(min);
}

describe('formas con ruido', () => {
  it('line', () => accuracy('line', 'line', (r) => [lineS(r, 1.5)]));
  it('line (jitter 3px)', () => accuracy('line j3', 'line', (r) => [lineS(r, 3)]));
  it('ellipse', () => accuracy('ellipse', 'ellipse', (r) => [ellipseS(r, 1.5)]));
  it('ellipse (jitter 3px)', () => accuracy('ellipse j3', 'ellipse', (r) => [ellipseS(r, 3)]));
  it('rect (con rotación)', () => accuracy('rect', 'rect', (r) => [rectS(r, 1.5)]));
  it('rect (jitter 3px)', () => accuracy('rect j3', 'rect', (r) => [rectS(r, 3)]));
  it('triangle', () => accuracy('triangle', 'triangle', (r) => [triangleS(r, 1.5)]));
  it('arrow un trazo', () => accuracy('arrow single', 'arrow', (r) => [arrowSingleS(r, 1.5)]));
  it('arrow multi-trazo', () => accuracy('arrow multi', 'arrow', (r) => arrowMultiS(r, 1.5, 250)));
});

describe('falsos positivos -> freehand', () => {
  for (const kind of [0, 1, 2, 3, 4]) {
    it(`garabato tipo ${kind}`, () => accuracy(`scribble ${kind}`, 'freehand', (r) => [scribbleS(r, 1.5, kind)]));
  }
  for (const kind of [0, 1, 2, 3]) {
    it(`mano alzada ${kind}`, () => accuracy(`hand ${kind}`, 'freehand', (r) => [handS(r, kind, 1.5)]));
  }
  it('V sola sin línea previa', () => {
    const [, vee] = arrowMultiS(rng(3));
    expect(recognize([vee]).shape.type).toBe('freehand');
  });
});

describe('detalles de salida', () => {
  it('rect conserva la rotación', () => {
    let good = 0;
    for (const s of SEEDS) {
      const r = rng(s * 31);
      const res = recognize([rectS(r, 1)]);
      if (res.shape.type === 'rect' && Math.abs(res.shape.angle) <= Math.PI / 4 + 1e-6) good++;
    }
    expect(good / SEEDS.length).toBeGreaterThan(0.9);
  });

  it('arrow multi-trazo consume la línea previa y apunta a la V', () => {
    const [line, vee] = arrowMultiS(rng(11));
    const res = recognize([line, vee]);
    expect(res.shape.type).toBe('arrow');
    expect(res.consumedIds).toEqual([line.id]);
    if (res.shape.type === 'arrow') {
      const end = line.points[line.points.length - 1];
      expect(Math.hypot(res.shape.b.x - end.x, res.shape.b.y - end.y)).toBeLessThan(25);
      expect(res.shape.headSize).toBeGreaterThan(10);
    }
  });

  it('V tras más de 600 ms NO es flecha (no consume)', () => {
    const [line, vee] = arrowMultiS(rng(11), 1.5, 900);
    const res = recognize([line, vee]);
    expect(res.shape.type).not.toBe('arrow');
    expect(res.consumedIds).toEqual([]);
  });

  it('V lejos del extremo de la línea no es flecha', () => {
    const [line, vee] = arrowMultiS(rng(11));
    const moved: Stroke = { ...vee, points: vee.points.map((p) => ({ ...p, x: p.x + 400, y: p.y + 400 })) };
    expect(recognize([line, moved]).consumedIds).toEqual([]);
  });

  it('confianza siempre en 0..1 y sensibilidad modula el umbral', () => {
    const r = rng(5);
    const st = [lineS(r, 6)];
    for (const sens of [0, 0.5, 1]) {
      const c = recognize(st, { sensitivity: sens }).shape.confidence;
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(1);
    }
    // un círculo muy deformado: con sensibilidad baja es freehand, alta puede aceptarse
    const lo = recognize([scribbleS(rng(2), 1.5, 3)], { sensitivity: 0 }).shape.type;
    expect(lo).toBe('freehand');
  });

  it('entradas degeneradas no lanzan', () => {
    expect(recognize([]).shape.type).toBe('freehand');
    expect(recognize([{ id: 'a', points: [] }]).shape.type).toBe('freehand');
    expect(recognize([{ id: 'a', points: [{ x: 1, y: 1, t: 0, p: 1 }] }]).shape.type).toBe('freehand');
    const same = Array.from({ length: 10 }, (_, i) => ({ x: 5, y: 5, t: i, p: 1 }));
    expect(recognize([{ id: 'a', points: same }]).shape.type).toBe('freehand');
  });
});
