// Lógica pura (sin Electron) para captura: nombres de archivo y cálculo de tamaños/recortes.

const pad = (n: number, len = 2) => String(n).padStart(len, '0');

/** Nombre de archivo con fecha local: InkOverlay_2026-12-17_14-05-09.png */
export function captureFileName(date: Date, ext = 'png'): string {
  const d = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const t = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  return `InkOverlay_${d}_${t}.${ext}`;
}

/** Evita colisiones: si el nombre existe añade _1, _2... */
export function uniqueFileName(name: string, exists: (n: string) => boolean): string {
  if (!exists(name)) return name;
  const dot = name.lastIndexOf('.');
  const base = dot >= 0 ? name.slice(0, dot) : name;
  const ext = dot >= 0 ? name.slice(dot) : '';
  let i = 1;
  while (exists(`${base}_${i}${ext}`)) i++;
  return `${base}_${i}${ext}`;
}

/** Tamaño en píxeles físicos que debe pedirse a desktopCapturer (thumbnailSize). */
export function physicalSize(size: { width: number; height: number }, scaleFactor: number) {
  const f = scaleFactor > 0 ? scaleFactor : 1;
  return { width: Math.max(1, Math.round(size.width * f)), height: Math.max(1, Math.round(size.height * f)) };
}

export type Rect = { x: number; y: number; w: number; h: number };

/** Recorte (en px de captura) a partir de un rectángulo en DIP, acotado a la imagen. */
export function cropRect(rectDip: Rect, scaleFactor: number, imgW: number, imgH: number): Rect {
  const f = scaleFactor > 0 ? scaleFactor : 1;
  const x = Math.min(imgW, Math.max(0, Math.round(rectDip.x * f)));
  const y = Math.min(imgH, Math.max(0, Math.round(rectDip.y * f)));
  const x2 = Math.min(imgW, Math.max(0, Math.round((rectDip.x + rectDip.w) * f)));
  const y2 = Math.min(imgH, Math.max(0, Math.round((rectDip.y + rectDip.h) * f)));
  return { x, y, w: x2 - x, h: y2 - y };
}

/** Escala para dibujar el overlay (cualquier tamaño) sobre la captura. */
export function overlayScale(overlay: { width: number; height: number }, target: { width: number; height: number }) {
  return {
    sx: overlay.width > 0 ? target.width / overlay.width : 1,
    sy: overlay.height > 0 ? target.height / overlay.height : 1,
  };
}

/** Extrae los bytes base64 de un data URL (image/png). */
export function dataUrlToBase64(dataUrl: string): string {
  const m = /^data:[^;,]+(;base64)?,(.*)$/s.exec(dataUrl);
  if (!m || !m[1]) throw new Error('Data URL inválida (se esperaba base64)');
  return m[2];
}
