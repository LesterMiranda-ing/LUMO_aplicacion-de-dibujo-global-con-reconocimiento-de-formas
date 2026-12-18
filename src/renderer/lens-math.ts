// Matemática pura de la lupa (sin DOM).
export const ZOOM_MIN = 0.5;   // alejar: el círculo muestra más área que la real
export const ZOOM_MAX = 40;
export const SIZE_MIN = 140;
export const DEFAULT_ZOOM = 2.5;
export const DEFAULT_SIZE = 280;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export const clampZoom = (z: number) => clamp(z, ZOOM_MIN, ZOOM_MAX);
export const maxSize = (screenMin: number) => Math.max(SIZE_MIN, Math.round(screenMin * 0.95));
export const clampSize = (d: number, screenMin: number) => clamp(d, SIZE_MIN, maxSize(screenMin));

/** Rueda hacia arriba (deltaY<0) acerca; hacia abajo aleja. Exponencial para que se sienta uniforme. */
export const zoomBy = (z: number, deltaY: number) => clampZoom(z * Math.pow(1.0018, -deltaY));
export const sizeBy = (d: number, deltaY: number, screenMin: number) => clampSize(d * Math.pow(1.0012, -deltaY), screenMin);

/** Traslación de la imagen (ya escalada z, origen 0,0) dentro del círculo de diámetro d para que el punto (cx,cy) quede al centro. */
export const lensOffset = (cx: number, cy: number, d: number, z: number) => ({ x: d / 2 - cx * z, y: d / 2 - cy * z });

export const insideLens = (px: number, py: number, cx: number, cy: number, d: number) =>
  (px - cx) ** 2 + (py - cy) ** 2 <= (d / 2) ** 2;
