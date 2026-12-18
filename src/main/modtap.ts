// Atajo "solo modificadores" (pulsar y soltar Ctrl+Shift sin ninguna otra tecla).
// Electron no permite registrar eso con globalShortcut, así que se usa un gancho global de teclado (uiohook-napi).

export const CTRL_CODES = [29, 3613];   // UiohookKey.Ctrl / CtrlRight
export const SHIFT_CODES = [42, 54];    // UiohookKey.Shift / ShiftRight

/** Lógica pura (sin dependencias): detecta "toque" de Ctrl+Shift. */
export class ModifierTap {
  private ctrl = new Set<number>();
  private shift = new Set<number>();
  private dirty = false;   // se pulsó otra tecla/clic mientras había modificadores: es otro atajo, no un toque
  private armed = false;
  private since = 0;

  constructor(private onTap: () => void, private maxHoldMs = 900) {}

  key(down: boolean, code: number, now: number) {
    const isCtrl = CTRL_CODES.includes(code);
    const isShift = SHIFT_CODES.includes(code);
    if (!isCtrl && !isShift) {
      if (down && this.holding()) { this.dirty = true; this.armed = false; }
      return;
    }
    const set = isCtrl ? this.ctrl : this.shift;
    if (down) {
      set.add(code);
      if (this.ctrl.size && this.shift.size && !this.armed && !this.dirty) { this.armed = true; this.since = now; }
    } else {
      set.delete(code);
      if (this.armed) {
        this.armed = false;
        if (now - this.since <= this.maxHoldMs) this.onTap();
      }
      if (!this.holding()) this.dirty = false;
    }
  }

  /** Un clic con Ctrl/Shift pulsado (p. ej. Ctrl+Shift+clic) cancela el toque. */
  mouse() { if (this.holding()) { this.dirty = true; this.armed = false; } }

  private holding() { return this.ctrl.size > 0 || this.shift.size > 0; }
}

type Hook = {
  on(ev: string, cb: (e: any) => void): void;
  removeListener(ev: string, cb: (e: any) => void): void;
  start(): void; stop(): void;
};
let active: { hook: Hook; kd: (e: any) => void; ku: (e: any) => void; md: () => void } | null = null;

/** Inicia el gancho. Devuelve false si el módulo nativo no se pudo cargar. */
export function startModifierTap(onTap: () => void): boolean {
  stopModifierTap();
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const hook: Hook = require('uiohook-napi').uIOhook;
    const tap = new ModifierTap(onTap);
    const kd = (e: { keycode: number }) => tap.key(true, e.keycode, Date.now());
    const ku = (e: { keycode: number }) => tap.key(false, e.keycode, Date.now());
    const md = () => tap.mouse();
    hook.on('keydown', kd); hook.on('keyup', ku); hook.on('mousedown', md); hook.on('wheel', md);
    hook.start();
    active = { hook, kd, ku, md };
    return true;
  } catch (e) {
    console.error('No se pudo iniciar el gancho de teclado (uiohook-napi):', e);
    return false;
  }
}

export function stopModifierTap() {
  if (!active) return;
  const { hook, kd, ku, md } = active;
  active = null;
  try { hook.removeListener('keydown', kd); hook.removeListener('keyup', ku); hook.removeListener('mousedown', md); hook.removeListener('wheel', md); hook.stop(); }
  catch { /* ya detenido */ }
}
