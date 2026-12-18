import { DEFAULT_SETTINGS, MAX_PALETTE, RADIAL_ITEMS, Settings, TOOLBAR_ITEMS } from '../shared/types';

const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Super'] as const;
const MOD_ALIASES: Record<string, string> = {
  ctrl: 'Ctrl', control: 'Ctrl', commandorcontrol: 'Ctrl', cmdorctrl: 'Ctrl',
  alt: 'Alt', option: 'Alt', shift: 'Shift',
  super: 'Super', meta: 'Super', win: 'Super', cmd: 'Super', command: 'Super',
};
const NAMED_KEYS = new Set(['Space', 'Tab', 'Enter', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Up', 'Down', 'Left', 'Right', 'Escape']);

export type ParsedShortcut = { modifiers: string[]; key: string };

/** Parsea 'ctrl+shift+d' → {modifiers:['Ctrl','Shift'], key:'D'}; null si es inválido. */
export function parseShortcut(input: string): ParsedShortcut | null {
  if (typeof input !== 'string') return null;
  const parts = input.split('+').map(s => s.trim());
  if (parts.length < 2 || parts.some(p => p === '')) return null;
  const rawKey = parts[parts.length - 1];
  const mods = new Set<string>();
  for (const p of parts.slice(0, -1)) {
    const m = MOD_ALIASES[p.toLowerCase()];
    if (!m) return null;
    if (mods.has(m)) return null;
    mods.add(m);
  }
  if (mods.size === 0) return null;
  let key: string;
  if (/^[a-z0-9]$/i.test(rawKey)) key = rawKey.toUpperCase();
  else if (/^f([1-9]|1\d|2[0-4])$/i.test(rawKey)) key = rawKey.toUpperCase();
  else {
    const named = [...NAMED_KEYS].find(k => k.toLowerCase() === rawKey.toLowerCase());
    if (!named) return null;
    key = named;
  }
  const modifiers = MODIFIERS.filter(m => mods.has(m));
  return { modifiers, key };
}

export function formatShortcut(s: ParsedShortcut): string {
  return [...s.modifiers, s.key].join('+');
}

export function normalizeShortcut(input: string): string | null {
  if (typeof input === 'string' && /^\s*(ctrl|control)\s*\+\s*shift\s*$/i.test(input)) return 'Ctrl+Shift'; // atajo especial: solo modificadores
  const p = parseShortcut(input);
  return p ? formatShortcut(p) : null;
}

/** Construye un atajo a partir de un KeyboardEvent-like; null si falta modificador o tecla. */
export function shortcutFromEvent(e: { key: string; code?: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }): string | null {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Super');
  let key = e.key;
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(key)) return null;
  if (key === ' ') key = 'Space';
  else if (key.startsWith('Arrow')) key = key.slice(5);
  else if (key === 'Esc') key = 'Escape';
  if (!mods.length) return null;
  return normalizeShortcut([...mods, key].join('+'));
}

export function isHexColor(c: unknown): c is string {
  return typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);
}

/** '#abc' → '#aabbcc', minúsculas. */
export function normalizeHex(c: string): string {
  const m = /^#([0-9a-f]{3})$/i.exec(c);
  return (m ? '#' + m[1].split('').map(x => x + x).join('') : c).toLowerCase();
}

/** Paleta válida (1..12 colores únicos) o null si no es una lista usable. */
export function sanitizePalette(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const out: string[] = [];
  for (const c of input) {
    if (!isHexColor(c)) return null;
    const n = normalizeHex(c);
    if (!out.includes(n)) out.push(n);
  }
  if (!out.length) return null;
  return out.slice(0, MAX_PALETTE);
}

/** Lista de ids de botones: solo los conocidos, sin repetir, en el orden dado; null si queda vacía o no es lista. */
export function sanitizeItems(input: unknown, allowed: readonly string[]): string[] | null {
  if (!Array.isArray(input)) return null;
  const out: string[] = [];
  for (const id of input) if (typeof id === 'string' && allowed.includes(id) && !out.includes(id)) out.push(id);
  return out.length ? out : null;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Valida/sanea ajustes: devuelve siempre un Settings válido y la lista de campos corregidos. */
export function validateSettings(input: Partial<Settings> | null | undefined, base: Settings = DEFAULT_SETTINGS): { settings: Settings; errors: string[] } {
  const src = input ?? {};
  const errors: string[] = [];
  const s: Settings = { ...base };

  if (src.toggleHotkey !== undefined) {
    const n = normalizeShortcut(src.toggleHotkey);
    if (n) s.toggleHotkey = n; else errors.push('toggleHotkey');
  }
  if (src.snapMode !== undefined) {
    if (['hold', 'auto', 'off'].includes(src.snapMode)) s.snapMode = src.snapMode; else errors.push('snapMode');
  }
  if (src.holdMs !== undefined) {
    if (Number.isFinite(src.holdMs)) s.holdMs = Math.round(clamp(src.holdMs, 100, 2000)); else errors.push('holdMs');
  }
  if (src.sensitivity !== undefined) {
    if (Number.isFinite(src.sensitivity)) s.sensitivity = clamp(src.sensitivity, 0, 1); else errors.push('sensitivity');
  }
  if (src.fadeInk !== undefined) {
    if (typeof src.fadeInk === 'boolean') s.fadeInk = src.fadeInk; else errors.push('fadeInk');
  }
  if (src.fadeMs !== undefined) {
    if (Number.isFinite(src.fadeMs)) s.fadeMs = Math.round(clamp(src.fadeMs, 500, 30000)); else errors.push('fadeMs');
  }
  if (src.color !== undefined) {
    if (isHexColor(src.color)) s.color = src.color.toLowerCase(); else errors.push('color');
  }
  if (src.width !== undefined) {
    if (Number.isFinite(src.width)) s.width = clamp(num(src.width, base.width), 1, 40); else errors.push('width');
  }
  for (const k of ['drawAcrossScreens', 'lensAcrossScreens', 'lensPixelated', 'checkUpdates'] as const) {
    if (src[k] !== undefined) { if (typeof src[k] === 'boolean') s[k] = src[k]!; else errors.push(k); }
  }
  if (src.lensRender !== undefined) {
    if (src.lensRender === 'video' || src.lensRender === 'canvas') s.lensRender = src.lensRender; else errors.push('lensRender');
  }
  if (src.palette !== undefined) {
    const p = sanitizePalette(src.palette);
    if (p) s.palette = p; else errors.push('palette');
  }
  if (src.toolbarItems !== undefined) {
    const p = sanitizeItems(src.toolbarItems, TOOLBAR_ITEMS);
    if (p) s.toolbarItems = p; else errors.push('toolbarItems');
  }
  if (src.radialItems !== undefined) {
    const p = sanitizeItems(src.radialItems, RADIAL_ITEMS);
    if (p) s.radialItems = p; else errors.push('radialItems');
  }
  return { settings: s, errors };
}
