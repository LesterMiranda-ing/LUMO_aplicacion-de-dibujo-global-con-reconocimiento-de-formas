import { DEFAULT_PALETTE, DEFAULT_SETTINGS, MAX_PALETTE, RADIAL_ITEMS, Settings, TOOLBAR_ITEMS } from '../shared/types';
import { getInk, InkBridge, UiApi } from './api';
import { h } from './dom';
import { CATALOG } from './catalog';
import { shortcutFromEvent, validateSettings } from './logic';

/** Ventana de ajustes. `bridge` opcional (por defecto window.ink). */
export async function mountSettings(root: HTMLElement, api?: Pick<UiApi, 'setStyle'>, bridge: InkBridge | undefined = getInk()): Promise<() => void> {
  let current: Settings = DEFAULT_SETTINGS;
  try { if (bridge) current = validateSettings(await bridge.getSettings()).settings; } catch { /* usa defaults */ }

  const form = h('form', { class: 'ink-settings' }, { 'aria-label': 'Ajustes' });
  const status = h('p', { class: 'ink-status' }, { role: 'status', 'aria-live': 'polite' });
  let timer: ReturnType<typeof setTimeout> | undefined;

  const save = async (patch: Partial<Settings>) => {
    const { settings, errors } = validateSettings(patch, current);
    if (errors.length) { status.textContent = `Valor no válido: ${errors.join(', ')}`; return false; }
    current = settings;
    try { await bridge?.setSettings(patch); status.textContent = 'Guardado'; }
    catch { status.textContent = 'Error al guardar'; return false; }
    if (patch.color !== undefined || patch.width !== undefined) api?.setStyle({ color: current.color, width: current.width });
    clearTimeout(timer); timer = setTimeout(() => { status.textContent = ''; }, 1500);
    return true;
  };

  let n = 0;
  const field = (label: string, control: HTMLElement, hint?: string) => {
    const id = `ink-f${n++}`; control.id = id;
    const row = h('div', { class: 'ink-row' }, {}, h('label', { htmlFor: id }, {}, label), control);
    if (hint) row.append(h('small', {}, {}, hint));
    form.append(row);
  };
  const range = (min: number, max: number, step: number, v: number) => h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(v) });

  // atajo: se captura pulsando la combinación
  const hotkey = h('input', { type: 'text', readOnly: true, value: current.toggleHotkey });
  hotkey.onkeydown = async e => {
    if (e.key === 'Tab') return;
    e.preventDefault();
    const s = shortcutFromEvent(e);
    if (s && await save({ toggleHotkey: s })) hotkey.value = s;
    else if (!s && !['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) status.textContent = 'Usa al menos un modificador (Ctrl, Alt, Shift)';
  };
  field('Atajo global', hotkey, 'Por defecto: pulsa y suelta Ctrl+Shift. Para otra combinación, enfoca y púlsala.');
  const onlyMods = h('button', { type: 'button', class: 'ink-btn-text' }, {}, 'Usar solo Ctrl+Shift');
  onlyMods.onclick = async () => { if (await save({ toggleHotkey: 'Ctrl+Shift' })) hotkey.value = 'Ctrl+Shift'; };
  form.lastElementChild!.append(onlyMods);

  const snap = h('select', {}, {}, ...([['hold', 'Mantener quieto'], ['auto', 'Automático'], ['off', 'Desactivado']] as const).map(([v, l]) => h('option', { value: v, selected: v === current.snapMode }, {}, l)));
  snap.onchange = () => { void save({ snapMode: snap.value as Settings['snapMode'] }); syncEnabled(); };
  field('Modo de ajuste de formas', snap);

  const holdOut = h('output', {}, {}, `${current.holdMs} ms`);
  const hold = range(100, 2000, 50, current.holdMs);
  hold.oninput = () => { holdOut.value = `${hold.value} ms`; };
  hold.onchange = () => void save({ holdMs: Number(hold.value) });
  field('Tiempo de espera (hold)', hold); form.lastElementChild!.append(holdOut);

  const sensOut = h('output', {}, {}, current.sensitivity.toFixed(2));
  const sens = range(0, 1, 0.05, current.sensitivity);
  sens.oninput = () => { sensOut.value = Number(sens.value).toFixed(2); };
  sens.onchange = () => void save({ sensitivity: Number(sens.value) });
  field('Sensibilidad', sens); form.lastElementChild!.append(sensOut);

  const fade = h('input', { type: 'checkbox', checked: current.fadeInk });
  fade.onchange = () => { void save({ fadeInk: fade.checked }); syncEnabled(); };
  field('Desvanecer tinta', fade);

  const fadeMs = range(500, 30000, 500, current.fadeMs);
  fadeMs.onchange = () => void save({ fadeMs: Number(fadeMs.value) });
  field('Duración del desvanecido (ms)', fadeMs);

  const color = h('input', { type: 'color', value: current.color });
  color.onchange = () => void save({ color: color.value });
  field('Color por defecto', color);

  const width = range(1, 40, 1, current.width);
  width.onchange = () => void save({ width: Number(width.value) });
  field('Grosor por defecto', width);

  const heading = (t: string, hint?: string) => {
    form.append(h('h3', { class: 'ink-h' }, {}, t));
    if (hint) form.append(h('p', { class: 'ink-hint' }, {}, hint));
  };

  // ----- varias pantallas -----
  heading('Varias pantallas', 'Con tus monitores como un solo escritorio.');
  const drawAcross = h('input', { type: 'checkbox', checked: current.drawAcrossScreens });
  drawAcross.onchange = () => void save({ drawAcrossScreens: drawAcross.checked });
  field('Dibujar entre pantallas (un trazo puede seguir en la otra pantalla)', drawAcross);
  const lensAcross = h('input', { type: 'checkbox', checked: current.lensAcrossScreens });
  lensAcross.onchange = () => void save({ lensAcrossScreens: lensAcross.checked });
  field('Lupa entre pantallas (arrástrala de una pantalla a otra)', lensAcross);
  const lensPix = h('input', { type: 'checkbox', checked: current.lensPixelated });
  lensPix.onchange = () => void save({ lensPixelated: lensPix.checked });
  field('Lupa con píxeles nítidos (sin suavizado: bordes duros al ampliar)', lensPix);
  const lensRender = h('select', {}, {}, ...([['video', 'Directo (recomendado)'], ['canvas', 'Compuesto (alternativa)']] as const).map(([v, l]) => h('option', { value: v, selected: v === current.lensRender }, {}, l)));
  lensRender.onchange = () => void save({ lensRender: lensRender.value as Settings['lensRender'] });
  field('Método de dibujo de la lupa (si se ve borrosa, prueba el otro)', lensRender);

  // ----- actualizaciones -----
  heading('Actualizaciones');
  const upd = h('input', { type: 'checkbox', checked: current.checkUpdates });
  upd.onchange = () => void save({ checkUpdates: upd.checked });
  field('Avisar cuando haya una versión nueva (consulta GitHub, no envía datos tuyos)', upd);

  // ----- colores de la paleta -----
  heading('Colores de la paleta', 'Aparecen en la barra y en el menú de clic derecho.');
  const palBox = h('div', { class: 'ink-pal' });
  const renderPalette = () => {
    palBox.replaceChildren();
    current.palette.forEach((c, i) => {
      const inp = h('input', { type: 'color', value: c }, { 'aria-label': `Color ${i + 1}` });
      inp.onchange = async () => { await save({ palette: current.palette.map((x, j) => (j === i ? inp.value : x)) }); renderPalette(); };
      const del = h('button', { type: 'button', class: 'ink-x', title: 'Quitar color' }, { 'aria-label': `Quitar color ${i + 1}` }, '×');
      del.disabled = current.palette.length <= 1;
      del.onclick = async () => { if (await save({ palette: current.palette.filter((_, j) => j !== i) })) renderPalette(); };
      palBox.append(h('span', { class: 'ink-pal-cell' }, {}, inp, del));
    });
    const add = h('button', { type: 'button', class: 'ink-btn-text' }, {}, '+ Añadir color');
    add.disabled = current.palette.length >= MAX_PALETTE;
    add.onclick = async () => { if (await save({ palette: [...current.palette, '#ff2d95'] })) renderPalette(); };
    const def = h('button', { type: 'button', class: 'ink-btn-text' }, {}, 'Colores por defecto');
    def.onclick = async () => { if (await save({ palette: [...DEFAULT_PALETTE] })) renderPalette(); };
    palBox.append(add, def);
  };
  form.append(palBox);

  // ----- botones (barra y menú radial): marcar = mostrar; ▲▼ = orden -----
  const editors: (() => void)[] = [];
  const itemsEditor = (title: string, hint: string, all: readonly string[], key: 'toolbarItems' | 'radialItems') => {
    heading(title, hint);
    const box = h('div', { class: 'ink-items' });
    const render = () => {
      box.replaceChildren();
      const sel = current[key];
      for (const id of [...sel, ...all.filter(x => !sel.includes(x))]) {
        const on = sel.includes(id), pos = sel.indexOf(id), meta = CATALOG[id];
        const cb = h('input', { type: 'checkbox', checked: on }, { 'aria-label': meta.label });
        cb.onchange = async () => {
          const next = cb.checked ? [...sel, id] : sel.filter(x => x !== id);
          if (!(await save({ [key]: next } as Partial<Settings>))) { cb.checked = on; status.textContent = 'Deja al menos un botón'; return; }
          render();
        };
        const move = (d: number) => async () => {
          const next = [...sel]; [next[pos], next[pos + d]] = [next[pos + d], next[pos]];
          if (await save({ [key]: next } as Partial<Settings>)) render();
        };
        const up = h('button', { type: 'button', class: 'ink-x', title: 'Subir' }, { 'aria-label': `Subir ${meta.label}` }, '▲');
        const down = h('button', { type: 'button', class: 'ink-x', title: 'Bajar' }, { 'aria-label': `Bajar ${meta.label}` }, '▼');
        up.disabled = !on || pos === 0; down.disabled = !on || pos === sel.length - 1;
        up.onclick = move(-1); down.onclick = move(1);
        box.append(h('div', { class: 'ink-item-row' + (on ? '' : ' off') }, {}, cb, h('span', { class: 'ink-item-ico' }, {}, meta.icon), h('span', { class: 'ink-item-lbl' }, {}, meta.label), up, down));
      }
    };
    form.append(box);
    editors.push(render);
  };
  itemsEditor('Botones de la barra', 'Marca los que quieres ver y ordénalos.', TOOLBAR_ITEMS, 'toolbarItems');
  itemsEditor('Botones del menú rápido (clic derecho)', 'El círculo interior muestra los botones; "Colores" añade el anillo de colores.', RADIAL_ITEMS, 'radialItems');
  renderPalette(); editors.forEach(r => r());

  const reset = h('button', { type: 'button', class: 'ink-btn wide' }, {}, 'Restablecer valores');
  reset.onclick = async () => {
    if (!(await save({ ...DEFAULT_SETTINGS }))) return;
    hotkey.value = current.toggleHotkey; snap.value = current.snapMode; hold.value = String(current.holdMs);
    holdOut.value = `${current.holdMs} ms`; sens.value = String(current.sensitivity); sensOut.value = current.sensitivity.toFixed(2);
    fade.checked = current.fadeInk; fadeMs.value = String(current.fadeMs); color.value = current.color; width.value = String(current.width);
    drawAcross.checked = current.drawAcrossScreens; lensAcross.checked = current.lensAcrossScreens; lensPix.checked = current.lensPixelated; lensRender.value = current.lensRender; upd.checked = current.checkUpdates;
    renderPalette(); editors.forEach(r => r());
    syncEnabled();
  };
  form.append(reset, status);
  form.onsubmit = e => e.preventDefault();

  function syncEnabled() {
    hold.disabled = snap.value !== 'hold';
    fadeMs.disabled = !fade.checked;
  }
  syncEnabled();

  root.append(form);
  return () => { clearTimeout(timer); form.remove(); };
}
