import { describe, it, expect } from 'vitest';
import { parseShortcut, normalizeShortcut, shortcutFromEvent, validateSettings, isHexColor } from './logic';
import { DEFAULT_SETTINGS } from '../shared/types';

describe('shortcuts', () => {
  it('parses and normalizes', () => {
    expect(parseShortcut('ctrl+shift+d')).toEqual({ modifiers: ['Ctrl', 'Shift'], key: 'D' });
    expect(normalizeShortcut('shift + control + f5')).toBe('Ctrl+Shift+F5');
    expect(normalizeShortcut('Win+space')).toBe('Super+Space');
  });
  it('rejects invalid', () => {
    expect(normalizeShortcut('control + SHIFT')).toBe('Ctrl+Shift');
    for (const bad of ['', 'd', 'Ctrl', 'Ctrl+', 'Ctrl+Ctrl+D', 'Foo+D', 'Ctrl+ab', 'Ctrl+F25']) expect(parseShortcut(bad)).toBeNull();
  });
  it('from event', () => {
    const e = { key: 'd', ctrlKey: true, altKey: false, shiftKey: true, metaKey: false };
    expect(shortcutFromEvent(e)).toBe('Ctrl+Shift+D');
    expect(shortcutFromEvent({ ...e, key: 'Shift' })).toBeNull();
    expect(shortcutFromEvent({ ...e, ctrlKey: false, shiftKey: false })).toBeNull();
    expect(shortcutFromEvent({ ...e, key: 'ArrowUp' })).toBe('Ctrl+Shift+Up');
  });
});

describe('validateSettings', () => {
  it('keeps defaults on empty', () => {
    expect(validateSettings({})).toEqual({ settings: DEFAULT_SETTINGS, errors: [] });
  });
  it('clamps and reports', () => {
    const r = validateSettings({ holdMs: 99999, sensitivity: -1, width: 0, color: 'red', snapMode: 'x' as never, toggleHotkey: 'D' });
    expect(r.settings.holdMs).toBe(2000);
    expect(r.settings.sensitivity).toBe(0);
    expect(r.settings.width).toBe(1);
    expect(r.settings.color).toBe(DEFAULT_SETTINGS.color);
    expect(r.errors.sort()).toEqual(['color', 'snapMode', 'toggleHotkey']);
  });
  it('hex', () => { expect(isHexColor('#abc')).toBe(true); expect(isHexColor('#abcd')).toBe(false); });
});

import { sanitizePalette, sanitizeItems, normalizeHex } from './logic';
describe('personalización', () => {
  it('normaliza colores y los deduplica', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(sanitizePalette(['#FF0000', '#f00', '#00ff00'])).toEqual(['#ff0000', '#00ff00']);
  });
  it('rechaza paletas inválidas o vacías', () => {
    expect(sanitizePalette([])).toBeNull(); expect(sanitizePalette(['rojo'])).toBeNull(); expect(sanitizePalette('x')).toBeNull();
  });
  it('limita la paleta a 12', () => {
    const many = Array.from({ length: 20 }, (_, i) => '#' + (i + 1).toString(16).padStart(6, '0'));
    expect(sanitizePalette(many)!.length).toBe(12);
  });
  it('filtra botones desconocidos y repetidos, conserva el orden', () => {
    expect(sanitizeItems(['undo', 'zzz', 'pen', 'undo'], ['pen', 'undo'])).toEqual(['undo', 'pen']);
    expect(sanitizeItems([], ['pen'])).toBeNull(); expect(sanitizeItems(['zzz'], ['pen'])).toBeNull();
  });
  it('validateSettings acepta y rechaza personalización', () => {
    expect(validateSettings({ palette: ['#123456'], toolbarItems: ['pen', 'lens'] }).settings.toolbarItems).toEqual(['pen', 'lens']);
    expect(validateSettings({ toolbarItems: [] }).errors).toContain('toolbarItems');
  });
});
