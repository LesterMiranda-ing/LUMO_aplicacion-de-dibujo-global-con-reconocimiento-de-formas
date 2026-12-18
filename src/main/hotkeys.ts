import { globalShortcut } from 'electron';
import { startModifierTap, stopModifierTap } from './modtap';
import { drawStore, getMode, getPassThrough, requestEscape, toggleMode } from './overlay';

let toggleKey: string | null = null;
const DRAW_KEYS: [string, () => void][] = [
  ['Escape', requestEscape],
  ['CommandOrControl+Z', () => drawStore.apply({ k: 'undo' })],
  ['CommandOrControl+Y', () => drawStore.apply({ k: 'redo' })],
  ['CommandOrControl+Shift+Z', () => drawStore.apply({ k: 'redo' })],
];
const CLEAR_KEY = 'CommandOrControl+Shift+X';

function toAccel(s: string) { return s.replace(/\bCtrl\b/i, 'CommandOrControl'); }

const FALLBACK_KEY = 'CommandOrControl+Shift+D';
let label = '';
let hookFailed = false;
export const isModifierOnly = (h: string) => /^\s*(ctrl|control)\s*\+\s*shift\s*$/i.test(h);
/** Texto del atajo activo (para el menú de la bandeja). */
export function hotkeyLabel() { return label; }

export function registerToggle(hotkey: string): boolean {
  if (toggleKey) { globalShortcut.unregister(toggleKey); toggleKey = null; }
  stopModifierTap();
  hookFailed = false;
  if (isModifierOnly(hotkey)) {
    if (startModifierTap(toggleMode)) { label = 'Ctrl+Shift'; return true; }
    // El gancho nativo no cargó: se usa un atajo normal para no quedarse sin forma de activar la app.
    hookFailed = true;
    if (globalShortcut.register(FALLBACK_KEY, toggleMode)) { toggleKey = FALLBACK_KEY; label = 'Ctrl+Shift+D (el gancho de teclado no cargó)'; return true; }
    return false;
  }
  try {
    const k = toAccel(hotkey);
    if (globalShortcut.register(k, toggleMode)) { toggleKey = k; label = hotkey; return true; }
  } catch (e) { console.error('Atajo inválido', hotkey, e); }
  return false;
}

/** Atajos que solo existen mientras se dibuja (para no robar Esc/Ctrl+Z al resto del sistema). */
export function syncDrawKeys() {
  const on = getMode() === 'draw' && !getPassThrough(); // en modo atravesar no se roban teclas a la otra app
  for (const [k, fn] of DRAW_KEYS) {
    if (on) { if (!globalShortcut.isRegistered(k)) globalShortcut.register(k, fn); }
    else globalShortcut.unregister(k);
  }
}

export function registerAll(hotkey: string) {
  registerToggle(hotkey);
  globalShortcut.register(CLEAR_KEY, () => drawStore.apply({ k: 'clear' }));
  syncDrawKeys();
}

export function unregisterAll() { stopModifierTap(); globalShortcut.unregisterAll(); }
export const keyboardHookFailed = () => hookFailed;
