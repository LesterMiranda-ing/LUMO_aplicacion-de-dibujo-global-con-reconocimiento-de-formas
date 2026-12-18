import type { Tool } from '../shared/types';
import { DEFAULT_PALETTE, DEFAULT_SETTINGS, TOOLBAR_ITEMS } from '../shared/types';
import type { UiApi, UiConfig } from './api';
import { CATALOG, isToolId, runItem } from './catalog';
import { h } from './dom';

const DEFAULT_CONFIG: UiConfig = { items: [...TOOLBAR_ITEMS], palette: [...DEFAULT_PALETTE] };

/** Monta la barra flotante (arrastrable) con los botones y colores de `cfg`. Devuelve función de desmontaje. */
export function mountToolbar(root: HTMLElement, api: UiApi, cfg: UiConfig = DEFAULT_CONFIG): () => void {
  const st = api.getState?.() ?? { tool: 'pen' as Tool, color: cfg.palette[0] ?? DEFAULT_SETTINGS.color, width: DEFAULT_SETTINGS.width };
  const bar = h('div', { class: 'ink-toolbar' }, { role: 'toolbar', 'aria-label': 'Herramientas de dibujo' });
  const grip = h('div', { class: 'ink-grip', title: 'Arrastrar' }, { 'aria-hidden': 'true' }, '⋮⋮');
  bar.append(grip);

  const toolBtns = new Map<string, HTMLButtonElement>();
  const markTool = (t: string) => toolBtns.forEach((b, k) => { b.setAttribute('aria-pressed', String(k === t)); b.classList.toggle('active', k === t); });
  const selectTool = (t: Tool) => { api.setTool(t); markTool(t); };

  const swatches: HTMLButtonElement[] = [];
  const markColor = (c: string) => swatches.forEach(s => s.setAttribute('aria-checked', String(s.dataset.color === c)));

  let pass = false, lensOn = false;
  let passBtn: HTMLButtonElement | undefined, lensBtn: HTMLButtonElement | undefined;

  const makeButton = (id: string): HTMLButtonElement => {
    const meta = CATALOG[id];
    const title = id === 'pass' ? 'Atravesar: usar las ventanas de abajo sin salir (clic para volver a dibujar)'
      : id === 'lens' ? 'Lupa en vivo: rueda = tamaño, Ctrl+rueda = zoom, arrastrar = mover'
      : meta.key ? `${meta.label} (${meta.key})` : meta.label;
    const b = h('button', { class: 'ink-btn', type: 'button', title }, { 'aria-label': meta.label }, meta.icon);
    if (isToolId(id)) { b.setAttribute('aria-pressed', 'false'); toolBtns.set(id, b); b.onclick = () => selectTool(id); }
    else if (id === 'pass') { passBtn = b; b.classList.add('ink-pass'); b.setAttribute('aria-pressed', 'false'); b.onclick = () => api.setPassThrough?.(!pass); }
    else if (id === 'lens') { lensBtn = b; b.classList.add('ink-lens-btn'); b.setAttribute('aria-pressed', 'false'); b.onclick = () => api.toggleLens?.(); }
    else b.onclick = () => runItem(id, api);
    return b;
  };

  // Los botones seguidos se agrupan; los colores y el grosor van aparte.
  let group: HTMLElement | null = null;
  for (const id of cfg.items) {
    if (!CATALOG[id]) continue;
    if (id === 'colors') {
      group = null;
      const colors = h('div', { class: 'ink-group' }, { role: 'radiogroup', 'aria-label': 'Color' });
      for (const c of cfg.palette) {
        const s = h('button', { class: 'ink-swatch', type: 'button', title: c }, { role: 'radio', 'aria-label': `Color ${c}`, 'aria-checked': 'false' });
        s.dataset.color = c; s.style.background = c;
        s.onclick = () => { api.setStyle({ color: c }); markColor(c); };
        swatches.push(s); colors.append(s);
      }
      bar.append(colors);
    } else if (id === 'width') {
      group = null;
      const width = h('input', { type: 'range', min: '1', max: '40', value: String(st.width), className: 'ink-range' }, { 'aria-label': 'Grosor', title: 'Grosor' });
      width.oninput = () => api.setStyle({ width: Number(width.value) });
      bar.append(width);
    } else {
      if (!group) { group = h('div', { class: 'ink-group' }, { role: 'group' }); bar.append(group); }
      group.append(makeButton(id));
    }
  }
  root.append(bar);
  markTool(st.tool); markColor(st.color.toLowerCase());

  // Estado de "atravesar" y "lupa": lo manda main/renderer por eventos, así los botones siempre están sincronizados.
  const onPass = (e: Event) => {
    pass = !!(e as CustomEvent<boolean>).detail;
    passBtn?.classList.toggle('active', pass); passBtn?.setAttribute('aria-pressed', String(pass));
    bar.classList.toggle('passing', pass);
  };
  const onLens = (e: Event) => {
    lensOn = !!(e as CustomEvent<boolean>).detail;
    lensBtn?.classList.toggle('active', lensOn); lensBtn?.setAttribute('aria-pressed', String(lensOn));
  };
  document.addEventListener('ink:passthrough', onPass);
  document.addEventListener('ink:lens', onLens);

  // arrastre
  let drag: { dx: number; dy: number } | null = null;
  grip.onpointerdown = e => { const r = bar.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top }; grip.setPointerCapture(e.pointerId); };
  grip.onpointermove = e => { if (!drag) return; bar.style.left = `${e.clientX - drag.dx}px`; bar.style.top = `${e.clientY - drag.dy}px`; bar.style.transform = 'none'; };
  grip.onpointerup = () => { drag = null; };

  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? api.redo() : api.undo(); return; }
    if (e.ctrlKey && e.key.toLowerCase() === 'y') { e.preventDefault(); api.redo(); return; }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const t = [...toolBtns.keys()].find(id => CATALOG[id].key?.toLowerCase() === e.key.toLowerCase());
    if (t) selectTool(t as Tool);
  };
  document.addEventListener('keydown', onKey);
  return () => {
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('ink:passthrough', onPass);
    document.removeEventListener('ink:lens', onLens);
    bar.remove();
  };
}
