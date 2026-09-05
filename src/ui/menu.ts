// The module menu bar (UX-003): one shape for every card. A small bar in a
// card's header — `module`, `settings`, whatever the module declares — each
// word opening a drop-down list. Items are DATA: an action (with a checked
// state), a slider that mirrors a range input, a select as a group of
// choices, a submenu that opens inline, a separator. The menus drive the
// card's EXISTING controls, so the faces stay as they are and there is one
// source of truth: an item that mirrors a button clicks it and reads its
// `.on`; a slider item moves the row's own range and fires its `input`.
//
// One menu is open at a time; a pointer outside it or Esc closes it; the
// arrow keys walk it. The list lives on the body, fixed under its word,
// kept on screen.

export type MenuItem =
  | {
      kind: 'action';
      label: string;
      run: () => void;
      /** Shown lit; read when the list opens and after each run. */
      checked?: () => boolean;
      disabled?: () => boolean;
      /** A line of small print under the label. */
      hint?: string;
      /** Keep the list open after running (a toggle you may want to flip again). */
      stay?: boolean;
    }
  | { kind: 'slider'; label: string; input: HTMLInputElement }
  | { kind: 'select'; label: string; select: HTMLSelectElement }
  | { kind: 'sub'; label: string; hint?: string; items: () => MenuItem[] }
  | { kind: 'sep' };

export interface MenuSpec {
  id: string;
  label: string;
  items: () => MenuItem[];
}

let open: { pop: HTMLElement; word: HTMLButtonElement | null; at: { x: number; y: number } | null } | null = null;

function closeOpen(): void {
  if (!open) return;
  open.pop.remove();
  open.word?.classList.remove('open');
  open.word?.setAttribute('aria-expanded', 'false');
  open = null;
}

/** Anything pressed outside the open list closes it. */
document.addEventListener(
  'pointerdown',
  (e) => {
    if (!open) return;
    const t = e.target as Node;
    if (open.pop.contains(t) || open.word?.contains(t)) return;
    closeOpen();
  },
  { capture: true },
);
document.addEventListener('keydown', (e) => {
  if (!open) return;
  if (e.key === 'Escape') {
    const w = open.word;
    closeOpen();
    w?.focus();
    return;
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const focusables = Array.from(open.pop.querySelectorAll<HTMLElement>('button.mi:not([disabled]), input.mi-range'));
    if (focusables.length === 0) return;
    const i = focusables.findIndex((f) => f === document.activeElement);
    const n = e.key === 'ArrowDown' ? (i + 1) % focusables.length : (i - 1 + focusables.length) % focusables.length;
    focusables[n]?.focus();
    e.preventDefault();
  }
});
addEventListener('resize', closeOpen);

function text(label: string, cls: string): HTMLElement {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = label;
  return s;
}

function render(list: HTMLElement, items: MenuItem[], depth: number): void {
  for (const it of items) {
    if (it.kind === 'sep') {
      const hr = document.createElement('div');
      hr.className = 'mi-sep';
      list.appendChild(hr);
      continue;
    }
    if (it.kind === 'slider') {
      const row = document.createElement('label');
      row.className = 'mi mi-slider';
      row.style.setProperty('--depth', String(depth));
      row.appendChild(text(it.label, 'mi-label'));
      const v = text(it.input.value, 'mi-value');
      const r = document.createElement('input');
      r.type = 'range';
      r.className = 'mi-range';
      r.min = it.input.min;
      r.max = it.input.max;
      r.step = it.input.step || '1';
      r.value = it.input.value;
      r.setAttribute('aria-label', it.label);
      r.addEventListener('input', () => {
        it.input.value = r.value;
        it.input.dispatchEvent(new Event('input', { bubbles: true }));
        v.textContent = it.input.value;
      });
      row.appendChild(r);
      row.appendChild(v);
      list.appendChild(row);
      continue;
    }
    if (it.kind === 'select') {
      const head = document.createElement('div');
      head.className = 'mi-head';
      head.style.setProperty('--depth', String(depth));
      head.textContent = it.label;
      list.appendChild(head);
      for (const opt of Array.from(it.select.options)) {
        const b = document.createElement('button');
        b.className = 'mi';
        b.style.setProperty('--depth', String(depth + 1));
        b.setAttribute('role', 'menuitemradio');
        const paint = (): void => {
          const on = it.select.value === opt.value;
          b.classList.toggle('on', on);
          b.setAttribute('aria-checked', on ? 'true' : 'false');
        };
        b.appendChild(text(opt.textContent ?? opt.value, 'mi-label'));
        paint();
        b.addEventListener('click', () => {
          it.select.value = opt.value;
          it.select.dispatchEvent(new Event('change', { bubbles: true }));
          for (const sib of Array.from(list.querySelectorAll<HTMLButtonElement>('button.mi'))) sib.dispatchEvent(new Event('mi-paint'));
        });
        b.addEventListener('mi-paint', paint);
        list.appendChild(b);
      }
      continue;
    }
    if (it.kind === 'sub') {
      const b = document.createElement('button');
      b.className = 'mi mi-sub';
      b.style.setProperty('--depth', String(depth));
      b.setAttribute('aria-expanded', 'false');
      b.appendChild(text(it.label, 'mi-label'));
      b.appendChild(text('▸', 'mi-caret'));
      if (it.hint) b.appendChild(text(it.hint, 'mi-hint'));
      const inner = document.createElement('div');
      inner.className = 'mi-inner';
      inner.hidden = true;
      let built = false;
      b.addEventListener('click', () => {
        const show = inner.hidden;
        if (show && !built) {
          built = true;
          render(inner, it.items(), depth + 1);
        }
        inner.hidden = !show;
        b.setAttribute('aria-expanded', show ? 'true' : 'false');
        b.classList.toggle('opened', show);
        keepOnScreen();
      });
      list.appendChild(b);
      list.appendChild(inner);
      continue;
    }
    // An action.
    const b = document.createElement('button');
    b.className = 'mi';
    b.style.setProperty('--depth', String(depth));
    b.setAttribute('role', it.checked ? 'menuitemcheckbox' : 'menuitem');
    b.appendChild(text(it.label, 'mi-label'));
    if (it.hint) b.appendChild(text(it.hint, 'mi-hint'));
    const paint = (): void => {
      const on = it.checked ? it.checked() : false;
      b.classList.toggle('on', on);
      if (it.checked) b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.disabled = it.disabled ? it.disabled() : false;
    };
    paint();
    b.addEventListener('mi-paint', paint);
    b.addEventListener('click', () => {
      it.run();
      if (it.stay || it.checked) {
        // A toggle: the list stays, every item repaints (a run may change siblings).
        for (const sib of Array.from(list.querySelectorAll<HTMLButtonElement>('button.mi'))) sib.dispatchEvent(new Event('mi-paint'));
      } else {
        closeOpen();
      }
    });
    list.appendChild(b);
  }
}

/** The open list stays inside the viewport: under (or above) its word, or at its point. */
function keepOnScreen(): void {
  if (!open) return;
  const { pop, word, at } = open;
  pop.style.maxHeight = `${String(Math.max(120, innerHeight - 24))}px`;
  const pr = pop.getBoundingClientRect();
  const w = word ? word.getBoundingClientRect() : { left: at?.x ?? 0, top: at?.y ?? 0, bottom: at?.y ?? 0 };
  let left = w.left;
  if (left + pr.width > innerWidth - 8) left = Math.max(8, innerWidth - 8 - pr.width);
  let top = w.bottom + 4;
  if (top + pr.height > innerHeight - 8) top = Math.max(8, w.top - 4 - pr.height);
  pop.style.left = `${String(left)}px`;
  pop.style.top = `${String(top)}px`;
}

function openList(items: MenuItem[], id: string, word: HTMLButtonElement | null, at: { x: number; y: number } | null): void {
  closeOpen();
  if (items.length === 0) return;
  const pop = document.createElement('div');
  pop.className = 'menu-pop';
  pop.setAttribute('role', 'menu');
  pop.dataset['menu'] = id;
  render(pop, items, 0);
  document.body.appendChild(pop);
  word?.classList.add('open');
  word?.setAttribute('aria-expanded', 'true');
  open = { pop, word, at };
  keepOnScreen();
  pop.querySelector<HTMLElement>('button.mi:not([disabled])')?.focus({ preventScroll: true });
}

/** A list at a point on the screen — the context menu (UX-004). */
export function openAt(x: number, y: number, items: MenuItem[], id = 'context'): void {
  openList(items, id, null, { x, y });
}

/** How long a finger holds still before it is a right-click. */
const HOLD_MS = 450;
const HOLD_SLOP_PX = 8;

/**
 * Offer a context menu on an element: right-click (or a trackpad's two-finger
 * press) and, on touch, a long press. `items` is asked with the point; null
 * or an empty list means "nothing here", and the browser keeps its own menu.
 * A long press cancels whatever hand the element had (a pointercancel is
 * sent, so a platter grab lets go) and swallows the click that would follow.
 */
export function onContext(el: HTMLElement, items: (p: { x: number; y: number }) => MenuItem[] | null): void {
  el.addEventListener('contextmenu', (e) => {
    const it = items({ x: e.clientX, y: e.clientY });
    if (!it || it.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    openAt(e.clientX, e.clientY, it);
  });
  let hold: { timer: ReturnType<typeof setTimeout>; x: number; y: number; id: number } | null = null;
  let swallow = false;
  const clear = (): void => {
    if (hold) clearTimeout(hold.timer);
    hold = null;
  };
  el.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      clear();
      const { clientX: x, clientY: y, pointerId: id } = e;
      hold = {
        x,
        y,
        id,
        timer: setTimeout(() => {
          hold = null;
          const it = items({ x, y });
          if (!it || it.length === 0) return;
          el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id, bubbles: true }));
          swallow = true;
          openAt(x, y, it);
        }, HOLD_MS),
      };
    },
    { capture: true },
  );
  el.addEventListener(
    'pointermove',
    (e) => {
      if (hold && hold.id === e.pointerId && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > HOLD_SLOP_PX) clear();
    },
    { capture: true },
  );
  el.addEventListener('pointerup', clear, { capture: true });
  el.addEventListener('pointercancel', clear, { capture: true });
  el.addEventListener(
    'click',
    (e) => {
      if (!swallow) return;
      swallow = false;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );
}

export class MenuBar {
  readonly el: HTMLElement;
  private readonly words = new Map<string, HTMLButtonElement>();

  constructor(
    host: HTMLElement,
    private readonly menus: MenuSpec[],
    /** Insert before this node in the host, or append. */
    before: Node | null = null,
  ) {
    this.el = document.createElement('span');
    this.el.className = 'menubar';
    this.el.setAttribute('role', 'menubar');
    for (const m of menus) {
      const b = document.createElement('button');
      b.className = 'mb';
      b.textContent = m.label;
      b.dataset['menu'] = m.id;
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (open?.word === b) closeOpen();
        else this.openMenu(m, b);
      });
      // Sliding along the bar with one open moves to the next word.
      b.addEventListener('pointerenter', () => {
        if (open && open.word && open.word !== b && open.word.parentElement === this.el) this.openMenu(m, b);
      });
      this.el.appendChild(b);
      this.words.set(m.id, b);
    }
    if (before && before.parentElement === host) host.insertBefore(this.el, before);
    else host.appendChild(this.el);
  }

  /** Open one of the bar's menus by id (the harness's hand; a context menu's too). */
  show(id: string): void {
    const m = this.menus.find((x) => x.id === id);
    const b = this.words.get(id);
    if (m && b) this.openMenu(m, b);
  }

  private openMenu(m: MenuSpec, word: HTMLButtonElement): void {
    openList(m.items(), m.id, word, null);
  }
}

/** Is any menu open? (The stage's swipes and drags keep their hands off.) */
export function menuOpen(): boolean {
  return open !== null;
}

export function closeMenus(): void {
  closeOpen();
}

/**
 * A module's `settings` menu, read off its face: every `.row[data-role]`
 * becomes a submenu named for the role (its label as the small print);
 * the row's buttons become items that click the button and show its `.on`,
 * its ranges become sliders, its selects groups of choices. Rows named in
 * `skip` are the instrument's hands (chops, loops), not settings.
 */
export function rowsMenu(card: HTMLElement, skip: string[] = ['chops', 'loops']): MenuItem[] {
  const rows = Array.from(card.querySelectorAll<HTMLElement>('.row[data-role]')).filter((r) => !skip.includes(r.dataset['role'] ?? ''));
  return rows.map((row) => {
    const role = row.dataset['role'] ?? 'row';
    const label = row.querySelector<HTMLElement>(':scope > .label')?.textContent?.trim() ?? '';
    return {
      kind: 'sub',
      label: role.replace(/-/g, ' '),
      hint: label,
      items: (): MenuItem[] => {
        const out: MenuItem[] = [];
        // A row may group its controls in plain boxes (a patch panel's pins): look inside.
        const pool = (Array.from(row.children) as HTMLElement[]).flatMap((c) => (c instanceof HTMLDivElement ? (Array.from(c.children) as HTMLElement[]) : [c]));
        for (const c of pool) {
          if (c.hidden || c.classList.contains('label')) continue;
          if (c instanceof HTMLButtonElement) {
            const btn = c;
            const name = (btn.textContent?.trim() || btn.getAttribute('aria-label') || btn.title || role).trim();
            const hint = btn.title && btn.title !== name ? btn.title : undefined;
            const item: MenuItem = {
              kind: 'action',
              label: name,
              hint,
              checked: () => btn.classList.contains('on') || btn.classList.contains('latched'),
              disabled: () => btn.disabled,
              run: () => btn.click(),
            };
            out.push(item);
          } else if (c instanceof HTMLInputElement && c.type === 'range') {
            out.push({ kind: 'slider', label: c.getAttribute('aria-label') ?? role, input: c });
          } else if (c instanceof HTMLSelectElement) {
            out.push({ kind: 'select', label: c.getAttribute('aria-label') ?? role, select: c });
          }
        }
        return out;
      },
    };
  });
}
