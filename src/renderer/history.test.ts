import { describe, it, expect } from 'vitest';
import { History, Item } from './history';
import { HoldDetector, holdEnabled, snapOnRelease, recentStrokes } from './snap';
import { toPt, hitItems, styleFor } from './tools';
import { fadeAlpha } from './render';

const mk = (id: string, pts = [{ x: 0, y: 0, t: 0, p: 0.5 }, { x: 10, y: 0, t: 100, p: 0.5 }]): Item =>
  ({ id, tool: 'pen', style: { color: '#f00', width: 4, opacity: 1 }, points: pts, endedAt: 0 });

describe('History', () => {
  it('undo/redo/clear', () => {
    const h = new History();
    h.add(mk('a')); h.add(mk('b'));
    expect(h.items.length).toBe(2);
    h.undo(); expect(h.items.map(i => i.id)).toEqual(['a']);
    h.redo(); expect(h.items.length).toBe(2);
    h.clear(); expect(h.items.length).toBe(0);
    h.undo(); expect(h.items.length).toBe(2);
    expect(h.undo() && h.undo() && h.undo()).toBe(false);
  });
  it('replace es una sola acción y add invalida redo', () => {
    const h = new History();
    h.add(mk('a')); h.add(mk('b'));
    h.replace(['a'], mk('c'));
    expect(h.items.map(i => i.id)).toEqual(['b', 'c']);
    h.undo(); expect(h.items.map(i => i.id)).toEqual(['a', 'b']);
    h.add(mk('d')); expect(h.canRedo).toBe(false);
  });
  it('prune no crea pasos', () => {
    const h = new History(); h.add(mk('a')); h.prune(i => i.id === 'a');
    expect(h.items.length).toBe(0);
  });
});

describe('HoldDetector', () => {
  it('dispara tras holdMs quieto, una vez', () => {
    const d = new HoldDetector(400, 3); d.start(0, 0, 0);
    d.move(1, 1, 200);
    expect(d.tick(399)).toBe(false);
    expect(d.tick(400)).toBe(true);
    expect(d.tick(900)).toBe(false);
  });
  it('movimiento > tolerancia reinicia', () => {
    const d = new HoldDetector(400, 3); d.start(0, 0, 0);
    d.move(10, 0, 300);
    expect(d.tick(500)).toBe(false);
    expect(d.tick(700)).toBe(true);
  });
});

describe('modos de snap', () => {
  it('hold/auto/off + shift', () => {
    expect(holdEnabled('hold', false, 'pen')).toBe(true);
    expect(holdEnabled('hold', true, 'pen')).toBe(false);
    expect(holdEnabled('auto', false, 'pen')).toBe(false);
    expect(snapOnRelease('auto', false, 'pen')).toBe(true);
    expect(snapOnRelease('auto', true, 'pen')).toBe(false);
    expect(snapOnRelease('off', false, 'pen')).toBe(false);
    expect(snapOnRelease('off', true, 'pen')).toBe(true);
    expect(snapOnRelease('off', false, 'shapes')).toBe(true);
  });
});

describe('recentStrokes', () => {
  it('agrupa trazos dentro de la ventana', () => {
    const items = [mk('old', [{ x: 0, y: 0, t: 0, p: 1 }]), mk('new', [{ x: 0, y: 0, t: 1900, p: 1 }])];
    const cur = { id: 'c', points: [{ x: 0, y: 0, t: 2000, p: 1 }] };
    expect(recentStrokes(items, cur).map(s => s.id)).toEqual(['new', 'c']);
  });
});

describe('tools/render', () => {
  it('toPt y estilos', () => {
    expect(toPt({ clientX: 1, clientY: 2, pressure: 0, pointerType: 'mouse' }, 5)).toEqual({ x: 1, y: 2, t: 5, p: 0.5 });
    expect(styleFor('highlighter', { color: '#f00', width: 4 }).opacity).toBeLessThan(1);
  });
  it('hitItems', () => {
    const items = [mk('a')];
    expect(hitItems(items, 5, 1, 2)).toEqual(['a']);
    expect(hitItems(items, 5, 50, 2)).toEqual([]);
  });
  it('fadeAlpha', () => {
    expect(fadeAlpha(0, 0, 1000)).toBe(1);
    expect(fadeAlpha(500, 0, 1000)).toBe(0.5);
    expect(fadeAlpha(2000, 0, 1000)).toBe(0);
  });
});
