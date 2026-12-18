import { describe, it, expect } from 'vitest';
import { clampZoom, zoomBy, sizeBy, clampSize, lensOffset, insideLens, ZOOM_MIN, ZOOM_MAX, SIZE_MIN } from './lens-math';

describe('lupa', () => {
  it('el zoom se limita', () => { expect(clampZoom(0.2)).toBe(ZOOM_MIN); expect(clampZoom(99)).toBe(ZOOM_MAX); });
  it('rueda arriba acerca, abajo aleja', () => { expect(zoomBy(2, -100)).toBeGreaterThan(2); expect(zoomBy(2, 100)).toBeLessThan(2); });
  it('el zoom nunca sale de los límites', () => {
    let z = 2.5; for (let i = 0; i < 200; i++) z = zoomBy(z, -120); expect(z).toBe(ZOOM_MAX);
    for (let i = 0; i < 400; i++) z = zoomBy(z, 120); expect(z).toBe(ZOOM_MIN);
  });
  it('el tamaño se limita a la pantalla', () => {
    expect(clampSize(10, 800)).toBe(SIZE_MIN); expect(clampSize(5000, 800)).toBe(760);
    expect(sizeBy(300, -120, 800)).toBeGreaterThan(300); expect(sizeBy(300, 120, 800)).toBeLessThan(300);
  });
  it('el punto bajo el centro de la lupa queda en el centro del círculo', () => {
    const d = 280, z = 3, cx = 500, cy = 300, o = lensOffset(cx, cy, d, z);
    expect(cx * z + o.x).toBeCloseTo(d / 2); expect(cy * z + o.y).toBeCloseTo(d / 2);
  });
  it('insideLens', () => { expect(insideLens(500, 300, 500, 300, 200)).toBe(true); expect(insideLens(700, 300, 500, 300, 200)).toBe(false); });
});
