import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { DEFAULT_SETTINGS, Settings } from '../shared/types';

let current: Settings | null = null;
const file = () => path.join(app.getPath('userData'), 'settings.json');

export function settingsPath(): string { return file(); }

export function getSettings(): Settings {
  if (current) return current;
  let loaded: Partial<Settings> = {};
  try { loaded = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { /* defaults */ }
  // v2: el atajo por defecto pasó de 'Ctrl+Shift+D' a 'Ctrl+Shift' (solo modificadores).
  const l = loaded as Partial<Settings> & { _v?: number };
  if ((l._v ?? 1) < 3 && Array.isArray(l.toolbarItems) && !l.toolbarItems.includes('settings')) l.toolbarItems = [...l.toolbarItems, 'settings'];
  if ((l._v ?? 1) < 2) { if (l.toggleHotkey === 'Ctrl+Shift+D') l.toggleHotkey = 'Ctrl+Shift'; l._v = 2; }
  l._v = 3;
  current = { ...DEFAULT_SETTINGS, ...loaded };
  return current;
}

export function setSettings(patch: Partial<Settings>): Settings {
  current = { ...getSettings(), ...patch };
  try {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    fs.writeFileSync(file(), JSON.stringify(current, null, 2), 'utf8');
  } catch (e) { console.error('No se pudo guardar settings', e); }
  return current;
}
