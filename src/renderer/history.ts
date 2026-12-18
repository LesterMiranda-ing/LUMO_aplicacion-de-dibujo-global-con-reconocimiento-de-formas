import type { Pt, Shape, Style, Tool } from '../shared/types';

export type Item = {
  id: string;
  tool: Tool;
  style: Style;
  points?: Pt[];   // trazo a mano alzada
  shape?: Shape;   // forma reconocida
  endedAt: number; // ms (Date.now) para fade; es el mismo reloj en todas las pantallas
  home?: number;   // id de la pantalla donde se empezó (para el modo "no dibujar entre pantallas")
};

/** Historial inmutable por instantáneas: undo/redo/clear sencillos y correctos. */
export class History {
  private past: Item[][] = [];
  private future: Item[][] = [];
  private cur: Item[] = [];

  get items(): readonly Item[] { return this.cur; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  private commit(next: Item[]) {
    this.past.push(this.cur);
    this.cur = next;
    this.future = [];
  }
  add(item: Item) { this.commit([...this.cur, item]); }
  /** Añade item retirando los consumidos, como una única acción. */
  replace(consumedIds: string[], item: Item) {
    const rm = new Set(consumedIds);
    this.commit([...this.cur.filter(i => !rm.has(i.id)), item]);
  }
  remove(ids: string[]) {
    const rm = new Set(ids);
    if (!this.cur.some(i => rm.has(i.id))) return;
    this.commit(this.cur.filter(i => !rm.has(i.id)));
  }
  clear() { if (this.cur.length) this.commit([]); }
  /** Quita elementos sin pasar por el historial (fade). */
  prune(pred: (i: Item) => boolean) {
    const keep = (i: Item) => !pred(i);
    this.cur = this.cur.filter(keep);
    this.past = this.past.map(s => s.filter(keep));
    this.future = this.future.map(s => s.filter(keep));
  }
  undo(): boolean {
    const p = this.past.pop();
    if (!p) return false;
    this.future.push(this.cur);
    this.cur = p;
    return true;
  }
  redo(): boolean {
    const f = this.future.pop();
    if (!f) return false;
    this.past.push(this.cur);
    this.cur = f;
    return true;
  }
}
