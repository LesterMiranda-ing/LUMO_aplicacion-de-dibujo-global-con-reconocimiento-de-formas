export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const { class: cls, ...rest } = props as Record<string, unknown>;
  if (cls) el.className = cls as string;
  Object.assign(el, rest);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

/** Navegación con flechas dentro de un grupo (roving tabindex). */
export function rovingFocus(container: HTMLElement, selector = 'button'): void {
  container.addEventListener('keydown', ev => {
    const items = Array.from(container.querySelectorAll<HTMLElement>(selector));
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    let n = i;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') n = (i + 1) % items.length;
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') n = (i - 1 + items.length) % items.length;
    else if (ev.key === 'Home') n = 0;
    else if (ev.key === 'End') n = items.length - 1;
    else return;
    ev.preventDefault();
    items[n].focus();
  });
}
