// A one-line picker: ◀ name ▶, a details line for the chosen item, and a
// row of verbs that act on it. The crate, the cassette's takes and the
// listener's keeps all use it, because a list of rows that each carry the
// same five buttons was eating the page (the owner's screenshot).
export interface PickerItem<T> {
  value: T;
  name: string;
  /** One short line under the name: length, source, share state. */
  details: string;
  /** Verbs for this item; a disabled verb is shown, not hidden. */
  verbs: { label: string; enabled?: boolean; run: (btn: HTMLButtonElement) => void }[];
}

import { onContext, type MenuItem } from './menu';

export class Picker<T> {
  private items: PickerItem<T>[] = [];
  private index = 0;
  private readonly nameEl: HTMLElement;
  private readonly detailsEl: HTMLElement;
  private readonly verbsEl: HTMLElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  /** A stable key per item, so the choice survives a refresh. */
  private readonly keyOf: (v: T) => string;
  private chosenKey: string | null = null;
  /** Called whenever the chosen item changes (a step, a choose, a refresh that moved it). */
  onChoice: (() => void) | null = null;

  constructor(root: HTMLElement, keyOf: (v: T) => string, private readonly empty: string) {
    this.keyOf = keyOf;
    const q = <E extends HTMLElement>(sel: string): E => {
      const e = root.querySelector<E>(sel);
      if (e === null) throw new Error(`picker is missing ${sel}`);
      return e;
    };
    this.nameEl = q('.pick');
    this.detailsEl = q('.pick-details');
    this.verbsEl = q('.pick-verbs');
    this.prevBtn = q<HTMLButtonElement>('.prev');
    this.nextBtn = q<HTMLButtonElement>('.next');
    this.prevBtn.addEventListener('click', () => this.step(-1));
    this.nextBtn.addEventListener('click', () => this.step(1));
    // Right-click / long-press anywhere on the picker: the chosen item's
    // verbs, and a step either way (UX-004).
    onContext(root, () => this.contextItems());
  }

  /** The chosen item's verbs as menu items, then previous / next. */
  contextItems(): MenuItem[] {
    const it = this.items[this.index];
    const out: MenuItem[] = [];
    if (it) {
      for (const v of it.verbs) {
        out.push({ kind: 'action', label: v.label, disabled: () => v.enabled === false, run: () => v.run(document.createElement('button')) });
      }
    }
    if (this.items.length > 1) {
      if (out.length > 0) out.push({ kind: 'sep' });
      out.push({ kind: 'action', label: 'previous', run: () => this.step(-1) });
      out.push({ kind: 'action', label: 'next', run: () => this.step(1) });
    }
    return out;
  }

  set(items: PickerItem<T>[]): void {
    this.items = items;
    const i = this.chosenKey === null ? -1 : items.findIndex((it) => this.keyOf(it.value) === this.chosenKey);
    this.index = i >= 0 ? i : Math.max(0, items.length - 1);
    this.render();
  }

  /** Choose an item by key (a newly made one, say). */
  choose(key: string): void {
    this.chosenKey = key;
    const i = this.items.findIndex((it) => this.keyOf(it.value) === key);
    if (i >= 0) this.index = i;
    this.render();
  }

  get chosen(): T | null {
    return this.items[this.index]?.value ?? null;
  }

  private step(d: number): void {
    if (this.items.length === 0) return;
    this.index = (this.index + d + this.items.length) % this.items.length;
    const it = this.items[this.index];
    this.chosenKey = it ? this.keyOf(it.value) : null;
    this.render();
  }

  private lastKey: string | null | undefined = undefined;

  private render(): void {
    const it = this.items[this.index];
    const key = it ? this.keyOf(it.value) : null;
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.onChoice?.();
    }
    this.prevBtn.disabled = this.items.length < 2;
    this.nextBtn.disabled = this.items.length < 2;
    this.verbsEl.textContent = '';
    if (!it) {
      this.nameEl.textContent = this.empty;
      this.detailsEl.textContent = '';
      return;
    }
    this.nameEl.textContent = it.name;
    this.nameEl.title = `${String(this.index + 1)} / ${String(this.items.length)}`;
    this.detailsEl.textContent = it.details;
    for (const v of it.verbs) {
      const b = document.createElement('button');
      b.textContent = v.label;
      b.disabled = v.enabled === false;
      b.addEventListener('click', () => v.run(b));
      this.verbsEl.appendChild(b);
    }
  }
}
