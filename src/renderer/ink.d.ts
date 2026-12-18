import type { Settings } from '../shared/types';
import type { Item } from './history';

export type DrawOp =
  | { k: 'add'; item: Item } | { k: 'replace'; ids: string[]; item: Item } | { k: 'remove'; ids: string[] }
  | { k: 'clear' } | { k: 'undo' } | { k: 'redo' };
export type LiveMsg = { id: string; end?: boolean; tool?: string; style?: unknown; add?: unknown[]; shape?: unknown };

export interface InkApi {
  onMode(cb: (mode: 'draw' | 'passive') => void): void;
  onClear(cb: () => void): void;
  onUndo(cb: () => void): void;
  onRedo(cb: () => void): void;
  getSettings(): Promise<Settings>;
  setPassThrough(v: boolean): void;
  onPassThrough(cb: (v: boolean) => void): void;
  setIgnore(v: boolean): void;
  lensStart(): Promise<{ id: string; width: number; height: number } | null>;
  lensStop(): void;
  onSettings(cb: (s: Settings) => void): void;
  openSettings(): void;
  onEscape(cb: () => void): void;
  escapeHandled(): void;
  onMarker(cb: (on: boolean) => void): void;
  drawOp?(op: DrawOp): void;
  onDrawSync?(cb: (m: { order: string[]; add: Item[] }) => void): void;
  drawLive?(msg: LiveMsg): void;
  onDrawLive?(cb: (m: LiveMsg) => void): void;
  onOrigin?(cb: (o: { x: number; y: number }) => void): void;
  onLock?(cb: (locked: boolean) => void): void;
  lensDragStart?(p: { dx: number; dy: number; z: number; d: number }): void;
  lensDragEnd?(): void;
  onLensTake?(cb: (p: { x: number; y: number; z: number; d: number }) => void): void;
  onLensPos?(cb: (p: { x: number; y: number }) => void): void;
  onLensRelease?(cb: () => void): void;
  grabScreen(): Promise<string | null>;
  setSettings(patch: Partial<Settings>): Promise<Settings>;
  requestCapture(overlayDataUrl: string): Promise<{ ok: boolean; path?: string; error?: string }>;
  /** opcional: avisar a main del cambio de modo */
  modeChanged?(mode: 'draw' | 'passive'): void;
}

declare global {
  interface Window { ink: InkApi; }
}
export {};
