import { DEFAULT_PALETTE } from '../shared/types';
import type { Settings, Style, Tool } from '../shared/types';

/** Interfaz mínima que el coordinador conecta con el canvas. */
export interface UiApi {
  setTool(tool: Tool): void;
  setStyle(style: Partial<Style>): void;
  undo(): void;
  redo(): void;
  clear(): void;
  capture(): void;
  /** Atravesar: el mouse pasa a las ventanas de abajo (la barra sigue activa). */
  setPassThrough?(on: boolean): void;
  /** Lupa circular con zoom (pausa el dibujo mientras está activa). */
  toggleLens?(): void;
  openSettings?(): void;
  /** Estado actual del canvas (para reconstruir la barra sin perder la selección). */
  getState?(): { tool: Tool; color: string; width: number };
}

/** Forma esperada de window.ink (preload). */
export interface InkBridge {
  getSettings(): Promise<Settings>;
  setSettings(patch: Partial<Settings>): Promise<Settings | void>;
}

export function getInk(): InkBridge | undefined {
  return (globalThis as unknown as { ink?: InkBridge }).ink;
}

export const PALETTE = DEFAULT_PALETTE;

/** Qué botones y colores mostrar (viene de los ajustes). */
export type UiConfig = { items: string[]; palette: string[] };
