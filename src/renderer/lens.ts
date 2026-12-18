// Lupa circular: video en vivo de la pantalla (o foto congelada de respaldo) con zoom, fondo desenfocado y
// tus dibujos ampliados. Dos formas de pintar (ajuste "lensRender"):
//  - 'video'  (por defecto): el video se amplía directamente con CSS, UNA sola etapa de escalado (la más nítida);
//             los dibujos van en un canvas encima.
//  - 'canvas': video y dibujos se componen en un solo canvas (útil si en algún equipo el otro método falla).
import { DEFAULT_SIZE, DEFAULT_ZOOM, insideLens, lensOffset, sizeBy, clampSize, clampZoom, zoomBy } from './lens-math';

type Source = { stream: MediaStream } | { image: string };
type OpenOpts = { z?: number; d?: number; silent?: boolean };

export class Lens {
  private bg: HTMLVideoElement | HTMLImageElement | null = null;   // fondo desenfocado; también es la fuente que se amplía
  private stream: MediaStream | null = null;
  private circle = document.createElement('div');
  private view = document.createElement('canvas');                // 'canvas': video+dibujos; 'video': solo dibujos
  private zoomEl: HTMLVideoElement | HTMLImageElement | null = null;   // modo 'video': el video ampliado con CSS
  /** 'video' = ampliar el video con CSS (una sola etapa); 'canvas' = componer todo en un canvas. */
  renderMode: 'video' | 'canvas' = 'video';
  private badge = document.createElement('div');
  private on = false;
  private cx = 0; private cy = 0;
  private d = DEFAULT_SIZE; private z = DEFAULT_ZOOM;
  private drag: { dx: number; dy: number } | null = null;
  private crossDragging = false;
  private badgeTimer = 0;
  private loop = 0;
  private pendingPos: { x: number; y: number } | null = null;

  /** Dibuja los trazos en el contexto dado (ya transformado al zoom de la lupa). */
  drawInk: ((ctx: CanvasRenderingContext2D) => void) | null = null;
  /** Se llama al cerrarse (para que main vuelva a incluir el overlay en la captura). */
  onClose: (() => void) | null = null;
  /** Si es true, al arrastrar se avisa a main para que la lupa pueda pasar a otras pantallas. */
  cross = false;
  /** true = sin suavizado (píxeles duros); false = interpolación bilineal. */
  pixelated = false;
  /** Rectángulo del círculo ya ajustado a píxeles físicos enteros (evita que Windows lo remuestree y lo difumine). */
  private box = { left: 0, top: 0, size: DEFAULT_SIZE, px: DEFAULT_SIZE, cx: 0, cy: 0 };
  onDragStart: ((p: { dx: number; dy: number; z: number; d: number }) => void) | null = null;
  onDragEnd: (() => void) | null = null;

  constructor() {
    this.circle.className = 'ink-lens-circle';
    this.view.className = 'ink-lens-view';
    this.badge.className = 'ink-lens-badge';
    this.circle.append(this.view);
    for (const el of [this.circle, this.badge]) { el.style.display = 'none'; document.body.append(el); }
    document.addEventListener('pointerdown', this.onDown, true);
    document.addEventListener('pointermove', this.onMove);
    document.addEventListener('pointerup', this.onUp);
    document.addEventListener('pointercancel', this.onUp);
    window.addEventListener('blur', this.onUp);
    document.addEventListener('wheel', this.onWheel, { passive: false });
    document.addEventListener('keydown', this.onKey);
    this.circle.addEventListener('dblclick', () => { this.z = DEFAULT_ZOOM; this.d = clampSize(DEFAULT_SIZE, this.screenMin()); this.layout(true); });
  }

  get active() { return this.on; }
  get params() { return { z: this.z, d: this.d }; }
  private screenMin() { return Math.min(window.innerWidth, window.innerHeight); }
  private emit() { document.dispatchEvent(new CustomEvent('ink:lens', { detail: this.on })); }

  showStream(stream: MediaStream, x: number, y: number, o: OpenOpts = {}) { this.open({ stream }, x, y, o); }
  showImage(image: string, x: number, y: number, o: OpenOpts = {}) { this.open({ image }, x, y, o); }

  /** Mueve la lupa (lo usa main cuando manda la posición durante un arrastre entre pantallas). */
  moveTo(x: number, y: number) {
    if (!this.on) { this.pendingPos = { x, y }; return; }
    this.cx = x; this.cy = y; this.layout();
  }

  private makeSource(src: Source): HTMLVideoElement | HTMLImageElement {
    if ('stream' in src) {
      const v = document.createElement('video');
      v.muted = true; v.autoplay = true; v.playsInline = true; v.srcObject = src.stream;
      void v.play().catch(() => {});
      return v;
    }
    const i = new Image(); i.draggable = false; i.src = src.image; return i;
  }

  private open(src: Source, x: number, y: number, o: OpenOpts) {
    this.clearMedia();
    if (o.z) this.z = clampZoom(o.z);
    if (o.d) this.d = o.d;
    this.d = clampSize(this.d, this.screenMin());
    if (this.pendingPos) { x = this.pendingPos.x; y = this.pendingPos.y; this.pendingPos = null; }
    this.cx = x; this.cy = y;
    if ('stream' in src) {
      this.stream = src.stream;
      // si el sistema corta la captura (cambio de pantalla, etc.) se cierra la lupa
      src.stream.getVideoTracks().forEach(t => { t.onended = () => this.hide(); });
    }
    const bg = this.makeSource(src);
    bg.className = 'ink-lens-bg';
    this.bg = bg;
    document.body.append(bg);
    this.view.className = this.renderMode === 'canvas' ? 'ink-lens-view compose' : 'ink-lens-view';
    if (this.renderMode === 'video') {
      const z = this.makeSource(src);
      z.className = 'ink-lens-img';
      z.style.width = `${window.innerWidth}px`; z.style.height = `${window.innerHeight}px`;
      z.style.imageRendering = this.pixelated ? 'pixelated' : 'auto';
      this.zoomEl = z;
      this.circle.replaceChildren(z, this.view);
    } else { this.zoomEl = null; this.circle.replaceChildren(this.view); }
    this.on = true;
    this.circle.style.display = '';
    document.body.style.cursor = 'grab';
    this.layout();
    if (!o.silent) this.flashBadge('Rueda: tamaño del círculo  ·  Ctrl + rueda: zoom  ·  arrastra para mover  ·  Esc: cerrar', 5500);
    this.startLoop();
    this.emit();
  }

  private clearMedia() {
    cancelAnimationFrame(this.loop); this.loop = 0;
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.bg?.remove(); this.bg = null;
    this.zoomEl = null; this.circle.replaceChildren(this.view);
  }

  hide() {
    if (!this.on) return;
    this.on = false; this.drag = null;
    this.clearMedia();
    this.circle.style.display = 'none'; this.badge.style.display = 'none';
    document.body.style.cursor = '';
    this.emit();
    this.onClose?.();
  }

  // ---- dibujo: cada fotograma se compone en el canvas del círculo ----
  private startLoop() {
    const tick = () => { if (!this.on) return; this.paintFrame(); this.loop = requestAnimationFrame(tick); };
    this.loop = requestAnimationFrame(tick);
  }

  private paintFrame() {
    const src = this.bg; if (!src) return;
    const { z } = this, { px, size, cx, cy } = this.box;
    const dpr = window.devicePixelRatio || 1;
    if (this.view.width !== px) { this.view.width = px; this.view.height = px; }
    const c = this.view.getContext('2d'); if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (this.renderMode === 'canvas') {
      c.fillStyle = '#000'; c.fillRect(0, 0, px, px);
      const nw = src instanceof HTMLVideoElement ? src.videoWidth : src.naturalWidth;
      const nh = src instanceof HTMLVideoElement ? src.videoHeight : src.naturalHeight;
      if (nw && nh) {
        // parte de la pantalla que cabe en el círculo, con el recorte alineado a píxeles ENTEROS del video
        const half = size / (2 * z), kx = nw / window.innerWidth, ky = nh / window.innerHeight;
        const sx = Math.round((cx - half) * kx), sy = Math.round((cy - half) * ky);
        const sw = Math.max(1, Math.round(2 * half * kx)), sh = Math.max(1, Math.round(2 * half * ky));
        c.imageSmoothingEnabled = !this.pixelated;
        c.imageSmoothingQuality = 'low';
        c.drawImage(src, sx, sy, sw, sh, 0, 0, px, px);
      }
    } else {
      c.clearRect(0, 0, px, px);   // el video lo amplía el navegador directamente; aquí solo van los dibujos
    }
    // los dibujos se vuelven a pintar vectoriales con el mismo zoom
    const o = lensOffset(cx, cy, size, z);
    c.setTransform(dpr * z, 0, 0, dpr * z, dpr * o.x, dpr * o.y);
    this.drawInk?.(c);
  }

  /** Posición/tamaño del círculo en pantalla. */
  private layout(showBadge = false) {
    // Todo en píxeles físicos enteros: tamaño y esquina. Si el círculo cae en medios píxeles, la GPU lo remuestrea y se ve borroso.
    const dpr = window.devicePixelRatio || 1;
    const px = Math.max(2, Math.round(this.d * dpr)), size = px / dpr;
    const left = Math.round((this.cx - size / 2) * dpr) / dpr, top = Math.round((this.cy - size / 2) * dpr) / dpr;
    this.box = { left, top, size, px, cx: left + size / 2, cy: top + size / 2 };
    const d = size, cx = this.cx, cy = this.cy;
    this.circle.style.width = this.circle.style.height = `${size}px`;
    this.circle.style.transform = `translate(${left}px, ${top}px)`;
    this.circle.dataset.zoom = this.z.toFixed(2); this.circle.dataset.size = String(Math.round(this.d));
    void d; void cx; void cy;
    if (this.zoomEl) {
      const o = lensOffset(this.box.cx, this.box.cy, size, this.z);
      this.zoomEl.style.transform = `translate(${o.x}px, ${o.y}px) scale(${this.z})`;
    }
    this.placeBadge();
    if (showBadge) this.flashBadge();
  }

  /** Pide redibujar ya (p. ej. cuando cambian los dibujos). */
  refresh() { if (this.on && !this.loop) this.paintFrame(); }

  private placeBadge() { this.badge.style.transform = `translate(${this.cx}px, ${this.cy + this.d / 2 + 14}px) translateX(-50%)`; }

  private flashBadge(text?: string, ms = 1100) {
    this.badge.textContent = text ?? `×${this.z.toFixed(1)}  ·  Ø ${Math.round(this.d)}`;
    this.badge.style.display = '';
    this.placeBadge();
    clearTimeout(this.badgeTimer);
    this.badgeTimer = window.setTimeout(() => { this.badge.style.display = 'none'; }, ms);
  }

  private onUi = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('.ink-toolbar, .ink-radial, .ink-toast');

  // Pulsar dentro del círculo lo arrastra; pulsar fuera lo trae hasta el cursor y sigue el arrastre.
  // Con "entre pantallas", la posición durante el arrastre la manda main (sigue el cursor global y le pasa la lupa
  // a la pantalla donde esté); si no, se mueve aquí mismo.
  private onDown = (e: PointerEvent) => {
    if (!this.on || e.button !== 0 || this.onUi(e.target)) return;
    if (insideLens(e.clientX, e.clientY, this.cx, this.cy, this.d)) this.drag = { dx: this.cx - e.clientX, dy: this.cy - e.clientY };
    else { this.drag = { dx: 0, dy: 0 }; this.cx = e.clientX; this.cy = e.clientY; this.layout(); }
    if (this.cross && this.onDragStart) { this.crossDragging = true; this.onDragStart({ ...this.drag, z: this.z, d: this.d }); }
    document.body.style.cursor = 'grabbing';
    e.preventDefault();
  };
  private onMove = (e: PointerEvent) => {
    if (!this.on || !this.drag || this.crossDragging) return;   // en modo entre pantallas la posición llega de main
    this.cx = e.clientX + this.drag.dx; this.cy = e.clientY + this.drag.dy; this.layout();
  };
  private onUp = () => {
    if (this.crossDragging) { this.crossDragging = false; this.onDragEnd?.(); }
    if (this.drag) { this.drag = null; if (this.on) document.body.style.cursor = 'grab'; }
  };

  // Rueda: tamaño del círculo. Ctrl o Shift + rueda: zoom.
  private onWheel = (e: WheelEvent) => {
    if (!this.on || this.onUi(e.target)) return;
    e.preventDefault();
    const dy = e.deltaY || e.deltaX; // con Shift, Windows manda el giro como deltaX
    if (e.ctrlKey || e.shiftKey) this.z = zoomBy(this.z, dy);
    else this.d = sizeBy(this.d, dy, this.screenMin());
    this.layout(true);
  };

  // Teclado: + / − cambian el zoom.
  private onKey = (e: KeyboardEvent) => {
    if (!this.on || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === '+' || e.key === '=') { this.z = zoomBy(this.z, -120); this.layout(true); }
    else if (e.key === '-' || e.key === '_') { this.z = zoomBy(this.z, 120); this.layout(true); }
  };
}
