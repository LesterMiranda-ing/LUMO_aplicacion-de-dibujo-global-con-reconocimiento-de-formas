import { describe, it, expect } from 'vitest';
import { ModifierTap } from './modtap';

const CTRL = 29, SHIFT = 42, D = 32, C = 46;
function run(steps: [boolean, number, number][] | ['mouse', number][]) {
  let taps = 0; const t = new ModifierTap(() => taps++);
  for (const s of steps as any[]) s[0] === 'mouse' ? t.mouse() : t.key(s[0], s[1], s[2]);
  return taps;
}

describe('ModifierTap (Ctrl+Shift)', () => {
  it('Ctrl+Shift pulsados y soltados = 1 toque', () => {
    expect(run([[true, CTRL, 0], [true, SHIFT, 50], [false, SHIFT, 120], [false, CTRL, 140]])).toBe(1);
  });
  it('funciona con Shift primero y Ctrl después', () => {
    expect(run([[true, SHIFT, 0], [true, CTRL, 50], [false, CTRL, 120], [false, SHIFT, 140]])).toBe(1);
  });
  it('la repetición de tecla al mantener no cuenta doble', () => {
    expect(run([[true, CTRL, 0], [true, SHIFT, 10], [true, SHIFT, 60], [true, SHIFT, 90], [false, SHIFT, 130], [false, CTRL, 150]])).toBe(1);
  });
  it('Ctrl+Shift+D (con otra tecla) no dispara', () => {
    expect(run([[true, CTRL, 0], [true, SHIFT, 10], [true, D, 20], [false, D, 60], [false, SHIFT, 80], [false, CTRL, 90]])).toBe(0);
  });
  it('Ctrl+C y luego Shift no dispara', () => {
    expect(run([[true, CTRL, 0], [true, C, 10], [false, C, 40], [true, SHIFT, 60], [false, SHIFT, 90], [false, CTRL, 100]])).toBe(0);
  });
  it('Ctrl+Shift+clic no dispara', () => {
    expect(run([[true, CTRL, 0], [true, SHIFT, 10], ['mouse', 0], [false, SHIFT, 80], [false, CTRL, 90]] as any)).toBe(0);
  });
  it('mantenerlas demasiado tiempo no dispara', () => {
    expect(run([[true, CTRL, 0], [true, SHIFT, 10], [false, SHIFT, 2500], [false, CTRL, 2600]])).toBe(0);
  });
  it('escribir letras sin modificadores no deja el estado sucio', () => {
    expect(run([[true, D, 0], [false, D, 20], [true, CTRL, 100], [true, SHIFT, 120], [false, CTRL, 200], [false, SHIFT, 210]])).toBe(1);
  });
  it('dos toques seguidos = 2', () => {
    expect(run([[true, CTRL, 0], [true, SHIFT, 10], [false, SHIFT, 60], [false, CTRL, 70], [true, CTRL, 400], [true, SHIFT, 410], [false, SHIFT, 460], [false, CTRL, 470]])).toBe(2);
  });
});
