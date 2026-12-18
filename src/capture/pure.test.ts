import { describe, it, expect } from 'vitest';
import { captureFileName, uniqueFileName, physicalSize, cropRect, overlayScale, dataUrlToBase64 } from './pure';

describe('pure', () => {
  it('captureFileName', () => {
    expect(captureFileName(new Date(2026, 0, 5, 3, 4, 9))).toBe('InkOverlay_2026-01-05_03-04-09.png');
  });
  it('uniqueFileName', () => {
    const taken = new Set(['a.png', 'a_1.png']);
    expect(uniqueFileName('a.png', n => taken.has(n))).toBe('a_2.png');
    expect(uniqueFileName('b.png', n => taken.has(n))).toBe('b.png');
  });
  it('physicalSize', () => {
    expect(physicalSize({ width: 1280, height: 720 }, 1.5)).toEqual({ width: 1920, height: 1080 });
    expect(physicalSize({ width: 100, height: 50 }, 0)).toEqual({ width: 100, height: 50 });
  });
  it('cropRect', () => {
    expect(cropRect({ x: 10, y: 10, w: 100, h: 50 }, 2, 1000, 1000)).toEqual({ x: 20, y: 20, w: 200, h: 100 });
    expect(cropRect({ x: -10, y: 0, w: 5000, h: 10 }, 1, 800, 600)).toEqual({ x: 0, y: 0, w: 800, h: 10 });
  });
  it('overlayScale', () => {
    expect(overlayScale({ width: 960, height: 540 }, { width: 1920, height: 1080 })).toEqual({ sx: 2, sy: 2 });
  });
  it('dataUrlToBase64', () => {
    expect(dataUrlToBase64('data:image/png;base64,QUJD')).toBe('QUJD');
    expect(() => dataUrlToBase64('nope')).toThrow();
  });
});
