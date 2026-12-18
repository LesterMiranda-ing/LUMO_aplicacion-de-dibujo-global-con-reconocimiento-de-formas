// Historial de dibujos COMPARTIDO por todas las pantallas. Vive en el proceso main (sin dependencias de Electron,
// para poder probarlo). Los renderers mandan operaciones y reciben {order, add}: el orden actual de ids y los items
// que esa pantalla todavía no conocía. Así deshacer/rehacer/borrar son iguales en todos los monitores.
import { History } from '../renderer/history';
import type { Item } from '../renderer/history';

export type Op =
  | { k: 'add'; item: Item }
  | { k: 'replace'; ids: string[]; item: Item }
  | { k: 'remove'; ids: string[] }
  | { k: 'clear' }
  | { k: 'undo' }
  | { k: 'redo' };

export type Sync = { order: string[]; add: Item[] };
export type SendFn = (clientId: number, msg: Sync) => void;

export class DrawStore {
  private h = new History();
  private sent = new Map<number, Set<string>>();

  constructor(private send: SendFn) {}

  get items(): readonly Item[] { return this.h.items; }

  addClient(id: number) { this.sent.set(id, new Set()); this.push(id); }
  removeClient(id: number) { this.sent.delete(id); }

  apply(op: Op) {
    switch (op.k) {
      case 'add': this.h.add(op.item); break;
      case 'replace': this.h.replace(op.ids, op.item); break;
      case 'remove': this.h.remove(op.ids); break;
      case 'clear': this.h.clear(); break;
      case 'undo': this.h.undo(); break;
      case 'redo': this.h.redo(); break;
      default: return;
    }
    this.pushAll();
  }

  /** Quita items sin pasar por el historial (tinta que se desvanece). Devuelve true si quitó alguno. */
  prune(pred: (i: Item) => boolean): boolean {
    const before = this.h.items.length;
    this.h.prune(pred);
    const changed = this.h.items.length !== before;
    if (changed) this.pushAll();
    return changed;
  }

  private message(id: number): Sync {
    const known = this.sent.get(id)!;
    const add: Item[] = [];
    for (const it of this.h.items) if (!known.has(it.id)) { add.push(it); known.add(it.id); }
    return { order: this.h.items.map(i => i.id), add };
  }
  private push(id: number) { this.send(id, this.message(id)); }
  private pushAll() { for (const id of this.sent.keys()) this.push(id); }
}
