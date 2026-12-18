import type { Tool } from '../shared/types';
import type { UiApi } from './api';

export type CatalogEntry = { label: string; icon: string; key?: string };

/** Todos los botones que el usuario puede mostrar u ocultar. */
export const CATALOG: Record<string, CatalogEntry> = {
  pass: { label: 'Atravesar (usar otras ventanas)', icon: '🖱' },
  lens: { label: 'Lupa', icon: '🔍' },
  pen: { label: 'Lápiz', icon: '✎', key: 'P' },
  highlighter: { label: 'Resaltador', icon: '🖍', key: 'H' },
  eraser: { label: 'Borrador', icon: '⌫', key: 'E' },
  shapes: { label: 'Formas', icon: '△', key: 'S' },
  colors: { label: 'Colores', icon: '🎨' },
  width: { label: 'Grosor', icon: '━' },
  undo: { label: 'Deshacer', icon: '↶', key: 'Ctrl+Z' },
  redo: { label: 'Rehacer', icon: '↷', key: 'Ctrl+Y' },
  clear: { label: 'Borrar todo', icon: '🗑' },
  capture: { label: 'Captura', icon: '📷' },
  settings: { label: 'Ajustes', icon: '⚙' },
};

export const TOOL_IDS: readonly string[] = ['pen', 'highlighter', 'eraser', 'shapes'];
export const isToolId = (id: string): id is Tool => TOOL_IDS.includes(id);

/** Ejecuta la acción de un botón (no sirve para 'colors' ni 'width'). */
export function runItem(id: string, api: UiApi): void {
  if (isToolId(id)) return api.setTool(id);
  switch (id) {
    case 'undo': return api.undo();
    case 'redo': return api.redo();
    case 'clear': return api.clear();
    case 'capture': return api.capture();
    case 'settings': return api.openSettings?.();
    case 'lens': return api.toggleLens?.();
    case 'pass': return api.setPassThrough?.(true);
  }
}
