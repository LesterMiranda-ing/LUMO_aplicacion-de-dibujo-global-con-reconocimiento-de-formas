import { DEFAULT_PALETTE, DEFAULT_SETTINGS } from '../shared/types';
import type { UiApi, UiConfig } from './api';
import { CATALOG, runItem } from './catalog';
import { h } from './dom';

type Item = { label: string; icon: string; run: (api: UiApi) => void; color?: string };

const DEFAULT_CONFIG: UiConfig = { items: [...DEFAULT_SETTINGS.radialItems], palette: [...DEFAULT_PALETTE] };

/** Posición polar de un ítem (pura, exportada para pruebas). */
export function polar(index: number, count: number, radius: number): { x: number; y: number } {
  const a = -Math.PI / 2 + (index / count) * Math.PI * 2;
  return { x: Math.round(Math.cos(a) * radius), y: Math.round(Math.sin(a) * radius) };
}

/** Paleta radial: clic derecho la abre en el cursor; Esc o clic fuera la cierra. */
export function mountRadial(root: HTMLElement, api: UiApi, cfg: UiConfig = DEFAULT_CONFIG): () => void {
  const menu = h('div', { class: 'ink-radial', hidden: true }, { role: 'menu', 'aria-label': 'Paleta radial' });
  root.append(menu);

  const close = () => { menu.hidden = true; menu.replaceChildren(); };
  const build = (x: number, y: number) => {
    menu.replaceChildren();
    menu.style.left = `${x}px`; menu.style.top = `${y}px`;
    const inner: Item[] = cfg.items.filter(id => id !== 'colors' && id !== 'width' && CATALOG[id])
      .map(id => ({ label: CATALOG[id].label, icon: CATALOG[id].icon, run: (a: UiApi) => runItem(id, a) }));
    const colors: Item[] = cfg.items.includes('colors')
      ? cfg.palette.slice(0, 12).map(c => ({ label: `Color ${c}`, icon: '', color: c, run: (a: UiApi) => a.setStyle({ color: c }) }))
      : [];
    const r1 = Math.max(70, Math.ceil(inner.length * 46 / (2 * Math.PI)));   // el anillo crece si hay muchos botones
    const r2 = r1 + 52;
    const layout: [Item[], number][] = [[inner, r1], [colors, r2]];
    for (const [items, r] of layout) {
      items.forEach((it, i) => {
        const p = polar(i, items.length, r);
        const b = h('button', { class: 'ink-radial-item', type: 'button', title: it.label }, { role: 'menuitem', 'aria-label': it.label }, it.icon);
        if (it.color) b.style.background = it.color;
        b.style.transform = `translate(${p.x}px, ${p.y}px)`;
        b.onclick = () => { it.run(api); close(); };
        menu.append(b);
      });
    }
    menu.hidden = false;
    (menu.querySelector('button') as HTMLElement | null)?.focus();
  };

  const onCtx = (e: MouseEvent) => { e.preventDefault(); build(e.clientX, e.clientY); };
  const onDown = (e: MouseEvent) => { if (!menu.hidden && !menu.contains(e.target as Node)) close(); };
  const onKey = (e: KeyboardEvent) => {
    if (menu.hidden) return;
    if (e.key === 'Escape') { close(); return; }
    const items = Array.from(menu.querySelectorAll<HTMLElement>('button'));
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  };
  // Esc lo recibe primero main (atajo global); avisa por este evento y el menú se cierra en vez de salir del dibujo.
  const onEsc = (e: Event) => { if (!menu.hidden) { close(); e.preventDefault(); } };
  document.addEventListener('ink:escape', onEsc);
  document.addEventListener('contextmenu', onCtx);
  document.addEventListener('mousedown', onDown);
  document.addEventListener('keydown', onKey);
  return () => {
    document.removeEventListener('ink:escape', onEsc);
    document.removeEventListener('contextmenu', onCtx);
    document.removeEventListener('mousedown', onDown);
    document.removeEventListener('keydown', onKey);
    menu.remove();
  };
}
