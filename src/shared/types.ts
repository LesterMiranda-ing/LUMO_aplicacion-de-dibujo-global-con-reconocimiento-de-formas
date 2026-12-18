// CONTRATO COMPARTIDO — no cambiar sin avisar al coordinador.
export type Pt = { x: number; y: number; t: number; p: number }; // t = ms, p = presión 0..1
export type Stroke = { id: string; points: Pt[] };

export type ShapeType = 'line' | 'arrow' | 'rect' | 'ellipse' | 'triangle' | 'freehand';
export type Vec = { x: number; y: number };

export type Shape =
  | { type: 'line';     a: Vec; b: Vec; confidence: number }
  | { type: 'arrow';    a: Vec; b: Vec; headSize: number; confidence: number }   // flecha de a -> b
  | { type: 'rect';     x: number; y: number; w: number; h: number; angle: number; confidence: number }
  | { type: 'ellipse';  cx: number; cy: number; rx: number; ry: number; angle: number; confidence: number }
  | { type: 'triangle'; pts: [Vec, Vec, Vec]; confidence: number }
  | { type: 'freehand'; points: Vec[]; confidence: number };

// recognize(strokes): strokes = trazos recientes agrupables (p.ej. línea + "V" de flecha en <600ms).
// Devuelve la forma para el ÚLTIMO trazo (puede consumir los previos: ver consumedIds).
export type RecognizeResult = { shape: Shape; consumedIds: string[] };
export type RecognizeFn = (strokes: Stroke[], opts?: { sensitivity?: number }) => RecognizeResult;

export type Tool = 'pen' | 'highlighter' | 'eraser' | 'shapes';
export type Style = { color: string; width: number; opacity: number };

// IPC main <-> renderer (canales)
// Botones disponibles (el orden de estas listas es el orden por defecto).
export const TOOLBAR_ITEMS = ['pass', 'lens', 'pen', 'highlighter', 'eraser', 'shapes', 'colors', 'width', 'undo', 'redo', 'clear', 'capture', 'settings'] as const;
export const RADIAL_ITEMS = ['pen', 'highlighter', 'eraser', 'shapes', 'undo', 'redo', 'clear', 'capture', 'lens', 'pass', 'settings', 'colors'] as const;
export const DEFAULT_PALETTE = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#0a84ff', '#bf5af2', '#ffffff', '#000000'];
export const MAX_PALETTE = 12;

export const IPC = {
  setMode: 'overlay:set-mode',        // main -> renderer: 'draw' | 'passive'
  modeChanged: 'overlay:mode-changed',// renderer -> main
  clearAll: 'overlay:clear',
  undo: 'overlay:undo',
  redo: 'overlay:redo',
  captureRequest: 'capture:request',  // renderer -> main
  captureResult: 'capture:result',
  passThrough: 'overlay:pass-through', // ambos sentidos: true = el mouse atraviesa el overlay
  setIgnore: 'overlay:set-ignore',     // renderer -> main: ignorar/no ignorar mouse (hover sobre la barra)
  lensStart: 'lens:start',             // renderer -> main (invoke): {id,width,height} de mi pantalla; excluye este overlay de la captura
  lensStop: 'lens:stop',               // renderer -> main: vuelve a incluir el overlay en la captura
  escape: 'overlay:escape',            // main -> renderers: se pulsó Esc (cerrar menú/lupa antes de salir)
  escapeHandled: 'overlay:escape-handled', // renderer -> main: alguien usó el Esc
  openSettings: 'settings:open',       // renderer -> main
  marker: 'screen:marker',             // main -> renderer: pinta/quita una marca para identificar la pantalla
  // historial de dibujos compartido (vive en main; las pantallas lo reciben y lo dibujan con su origen)
  drawOp: 'draw:op',                   // renderer -> main: añadir/reemplazar/borrar/deshacer...
  drawSync: 'draw:sync',               // main -> renderers: {order, add}
  drawLive: 'draw:live',               // trazo en curso, para verlo continuar en las otras pantallas
  origin: 'overlay:origin',            // main -> renderer: esquina de su pantalla en coordenadas globales
  lock: 'overlay:lock',                // main -> renderers: ajustes abiertos, la barra se bloquea
  lensDragStart: 'lens:drag-start',    // renderer -> main: empieza a arrastrar la lupa {dx,dy,z,d}
  lensDragEnd: 'lens:drag-end',
  lensTake: 'lens:take',               // main -> renderer: la lupa pasa a ESTA pantalla {x,y,z,d}
  lensPos: 'lens:pos',                 // main -> renderer: nueva posición mientras se arrastra {x,y}
  lensRelease: 'lens:release',         // main -> renderer: la lupa se fue a otra pantalla
  settingsChanged: 'settings:changed', // main -> renderers: Settings completo tras guardar
  grabScreen: 'capture:grab',          // renderer -> main (invoke): PNG dataURL de mi pantalla, sin overlays
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
} as const;

export type Settings = {
  toggleHotkey: string;     // default 'Ctrl+Shift' (solo modificadores: pulsar y soltar). También vale 'Ctrl+Shift+D', etc.
  snapMode: 'hold' | 'auto' | 'off'; // default 'hold' (mantener quieto 400 ms)
  holdMs: number;           // 400
  sensitivity: number;      // 0..1, default 0.5
  fadeInk: boolean; fadeMs: number;
  color: string; width: number;
  palette: string[];       // colores de la barra y del menú radial (1..12)
  toolbarItems: string[];  // botones visibles de la barra, en orden (ids de TOOLBAR_ITEMS)
  radialItems: string[];   // botones del menú de clic derecho, en orden (ids de RADIAL_ITEMS)
  drawAcrossScreens: boolean; // un trazo puede seguir dibujándose en las otras pantallas
  lensAcrossScreens: boolean; // la lupa se puede arrastrar de una pantalla a otra
  lensPixelated: boolean;     // lupa sin suavizado (píxeles duros) en vez de interpolación bilineal
  checkUpdates: boolean;      // avisar cuando haya una versión nueva en GitHub
  lensRender: 'video' | 'canvas'; // cómo pinta la lupa: 'video' = ampliación directa (por defecto), 'canvas' = compuesta
};
export const DEFAULT_SETTINGS: Settings = {
  toggleHotkey: 'Ctrl+Shift', snapMode: 'hold', holdMs: 400, sensitivity: 0.5,
  fadeInk: false, fadeMs: 3000, color: '#ff3b30', width: 4,
  palette: [...DEFAULT_PALETTE],
  toolbarItems: [...TOOLBAR_ITEMS],
  radialItems: ['pen', 'highlighter', 'eraser', 'shapes', 'undo', 'redo', 'clear', 'capture', 'colors'],
  drawAcrossScreens: true, lensAcrossScreens: true, lensPixelated: false, lensRender: 'video', checkUpdates: true,
};
