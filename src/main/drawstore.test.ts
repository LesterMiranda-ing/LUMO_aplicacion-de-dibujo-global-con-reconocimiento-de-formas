import { describe, it, expect } from 'vitest';
import { DrawStore, Sync } from './drawstore';
import type { Item } from '../renderer/history';

const item = (id: string, home = 1): Item => ({ id, tool: 'pen', style: { color: '#f00', width: 4, opacity: 1 }, points: [{ x: 0, y: 0, t: 0, p: 1 }], endedAt: 1000, home });
function setup() {
  const got: Record<number, Sync[]> = { 1: [], 2: [] };
  const s = new DrawStore((id, m) => got[id].push(m));
  s.addClient(1); s.addClient(2);
  return { s, got, last: (id: number) => got[id][got[id].length - 1] };
}

describe('DrawStore (historial compartido)', () => {
  it('un trazo hecho en una pantalla llega a todas', () => {
    const { s, last } = setup();
    s.apply({ k: 'add', item: item('a') });
    expect(last(1).order).toEqual(['a']); expect(last(2).order).toEqual(['a']);
    expect(last(2).add.map(i => i.id)).toEqual(['a']);
  });
  it('no reenvía items que la pantalla ya tiene', () => {
    const { s, last } = setup();
    s.apply({ k: 'add', item: item('a') }); s.apply({ k: 'add', item: item('b') });
    expect(last(1).add.map(i => i.id)).toEqual(['b']); expect(last(1).order).toEqual(['a', 'b']);
  });
  it('deshacer y rehacer valen para todas las pantallas', () => {
    const { s, last } = setup();
    s.apply({ k: 'add', item: item('a') }); s.apply({ k: 'add', item: item('b', 2) });
    s.apply({ k: 'undo' });
    expect(last(1).order).toEqual(['a']); expect(last(2).order).toEqual(['a']);
    s.apply({ k: 'redo' });
    expect(last(2).order).toEqual(['a', 'b']); expect(last(2).add).toEqual([]);   // b ya lo tenían
  });
  it('replace consume trazos previos como una sola acción', () => {
    const { s, last } = setup();
    s.apply({ k: 'add', item: item('a') }); s.apply({ k: 'replace', ids: ['a'], item: item('line') });
    expect(last(1).order).toEqual(['line']);
    s.apply({ k: 'undo' }); expect(last(1).order).toEqual(['a']);
  });
  it('clear y remove', () => {
    const { s, last } = setup();
    s.apply({ k: 'add', item: item('a') }); s.apply({ k: 'add', item: item('b') });
    s.apply({ k: 'remove', ids: ['a'] }); expect(last(1).order).toEqual(['b']);
    s.apply({ k: 'clear' }); expect(last(2).order).toEqual([]);
  });
  it('una pantalla nueva recibe todo lo actual', () => {
    const { s, got } = setup();
    s.apply({ k: 'add', item: item('a') });
    got[3] = []; (s as any).send = (id: number, m: Sync) => got[id].push(m);
    s.addClient(3);
    expect(got[3][0].order).toEqual(['a']); expect(got[3][0].add.map(i => i.id)).toEqual(['a']);
  });
  it('prune quita items caducados y avisa a todas', () => {
    const { s, last } = setup();
    s.apply({ k: 'add', item: item('a') }); s.apply({ k: 'add', item: { ...item('b'), endedAt: 9999 } });
    expect(s.prune(i => i.endedAt < 5000)).toBe(true);
    expect(last(1).order).toEqual(['b']); expect(s.prune(() => false)).toBe(false);
  });
});
