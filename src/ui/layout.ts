// The stage: cards tiled like windows a window manager arranges for you.
//
// The layout is a tree of splits — a row is cards side by side, a column is
// cards stacked — with a card at every leaf. Dragging a card over another
// shows the zone it would land in (left, right, above, below, or on top to
// swap) and dropping there splits the target's leaf; removing a card
// collapses splits with one child. The tree is saved per browser and the
// default is the desk layout: A | [console: mic / cassette / listener / crate] / metronome / session / crossfader | B.
//
// Arranging is opt-in (the footer's switch): with it off nothing here reacts
// to a hand, so a platter is always a platter.

export type Zone = 'left' | 'right' | 'top' | 'bottom' | 'swap';

/** A named rack: a split that is a thing of its own — a frame with a name,
 *  whose guts are the cards inside (SOFA.md D7: things nest). A rack keeps
 *  its frame down to one card; only an empty rack is gone. */
export interface RackFrame {
  id: string;
  name: string;
}
export type LayoutNode = { kind: 'split'; dir: 'row' | 'col'; children: LayoutNode[]; rack?: RackFrame } | { kind: 'card'; id: string };

export const DEFAULT_LAYOUT: LayoutNode = {
  kind: 'split',
  dir: 'row',
  children: [
    { kind: 'card', id: 'deck-a' },
    {
      kind: 'split',
      dir: 'col',
      children: [
        // The console: the person's things, a rack inside the rack.
        {
          kind: 'split',
          dir: 'col',
          rack: { id: 'console', name: 'console' },
          children: [
            { kind: 'card', id: 'microphone' },
            { kind: 'card', id: 'cassette' },
            { kind: 'card', id: 'listener' },
            { kind: 'card', id: 'crate' },
          ],
        },
        { kind: 'card', id: 'metronome' },
        { kind: 'card', id: 'session' },
        { kind: 'card', id: 'xfade' },
      ],
    },
    { kind: 'card', id: 'deck-b' },
  ],
};

const KEY = 'syrup.layout.v1';

export interface LayoutState {
  tree: LayoutNode;
  minimised: string[];
  hidden: string[];
  /** Cards a hand cannot lift (UX-002): movement only — they still minimise and hide. */
  locked: string[];
}

/** The desk as it starts: a known card the default tree does not carry
 *  starts hidden (new cards arrive quietly; the panel spindle lights the
 *  way to them). */
export function defaultLayout(known: string[]): LayoutState {
  return {
    tree: clone(DEFAULT_LAYOUT),
    minimised: [],
    hidden: known.filter((k) => !leaves(DEFAULT_LAYOUT).includes(k)),
    locked: [],
  };
}

export function loadLayout(known: string[]): LayoutState {
  const fallback = defaultLayout(known);
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const st = JSON.parse(raw) as LayoutState;
    // A save from before locks existed has none.
    st.locked = Array.isArray(st.locked) ? st.locked : [];
    return reconcile(st, known, { dropUnknown: false }) ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Hold a layout to this build's cards. Every known card must appear exactly
 * once: one the layout has never met joins the hidden list rather than
 * voiding the layout; a card this build does not have is dropped leaf by
 * leaf when `dropUnknown` (a rack from another build), else the whole thing
 * is refused (a save of our own that no longer makes sense). Null = refused.
 */
export function reconcile(st: LayoutState, known: string[], opts: { dropUnknown: boolean }): LayoutState | null {
  let tree = st.tree;
  const ids = leaves(tree);
  if (ids.length !== new Set(ids).size) return null;
  for (const id of ids) {
    if (known.includes(id)) continue;
    if (!opts.dropUnknown) return null;
    const t = remove(tree, id);
    if (!t) return null;
    tree = t;
  }
  const seen = new Set(leaves(tree));
  const hidden = st.hidden.filter((h) => known.includes(h));
  for (const id of known) if (!seen.has(id) && !hidden.includes(id)) hidden.push(id);
  return {
    tree,
    hidden,
    minimised: st.minimised.filter((m) => known.includes(m)),
    locked: st.locked.filter((l) => known.includes(l)),
  };
}

export function saveLayout(st: LayoutState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(st));
  } catch {
    /* fine */
  }
}

export function resetLayout(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* fine */
  }
}

function clone(n: LayoutNode): LayoutNode {
  return JSON.parse(JSON.stringify(n)) as LayoutNode;
}

export function leaves(n: LayoutNode): string[] {
  return n.kind === 'card' ? [n.id] : n.children.flatMap(leaves);
}

/** Remove a card; collapse splits left with one child. Returns the new tree (null if empty). */
export function remove(n: LayoutNode, id: string): LayoutNode | null {
  if (n.kind === 'card') return n.id === id ? null : n;
  const children = n.children.map((c) => remove(c, id)).filter((c): c is LayoutNode => c !== null);
  if (children.length === 0) return null;
  if (children.length === 1 && !n.rack) return children[0] ?? null;
  return { ...n, children };
}

/** Put `id` next to `target` in `zone`. `id` must not already be in the tree. */
export function insert(n: LayoutNode, target: string, id: string, zone: Zone): LayoutNode {
  if (n.kind === 'card') {
    if (n.id !== target) return n;
    if (zone === 'swap') return n; // handled by the caller
    const dir = zone === 'left' || zone === 'right' ? 'row' : 'col';
    const first = zone === 'left' || zone === 'top';
    const me: LayoutNode = { kind: 'card', id };
    return { kind: 'split', dir, children: first ? [me, n] : [n, me] };
  }
  // A split in the same direction absorbs the new card as a sibling rather
  // than nesting one more level.
  const idx = n.children.findIndex((c) => c.kind === 'card' && c.id === target);
  const dir = zone === 'left' || zone === 'right' ? 'row' : 'col';
  if (idx >= 0 && zone !== 'swap' && n.dir === dir) {
    const children = [...n.children];
    const me: LayoutNode = { kind: 'card', id };
    children.splice(zone === 'left' || zone === 'top' ? idx : idx + 1, 0, me);
    return { ...n, children };
  }
  return { ...n, children: n.children.map((c) => insert(c, target, id, zone)) };
}

export function swap(n: LayoutNode, a: string, b: string): LayoutNode {
  if (n.kind === 'card') return n.id === a ? { kind: 'card', id: b } : n.id === b ? { kind: 'card', id: a } : n;
  return { ...n, children: n.children.map((c) => swap(c, a, b)) };
}

/** Move `id` into `zone` of `target`: remove, then insert (or swap). */
export function move(tree: LayoutNode, id: string, target: string, zone: Zone): LayoutNode {
  if (id === target) return tree;
  if (zone === 'swap') return swap(tree, id, target);
  const without = remove(tree, id) ?? { kind: 'card', id: target };
  return insert(without, target, id, zone);
}

/** Build the DOM for a tree: nested split boxes with the card elements moved in. */
export function render(root: HTMLElement, tree: LayoutNode, cards: Map<string, HTMLElement>): void {
  root.textContent = '';
  const build = (n: LayoutNode): HTMLElement => {
    if (n.kind === 'card') {
      const el = cards.get(n.id);
      if (!el) throw new Error(`layout: no card ${n.id}`);
      return el;
    }
    const box = document.createElement('div');
    box.className = `split ${n.dir}`;
    for (const c of n.children) box.appendChild(build(c));
    if (!n.rack) return box;
    // A named rack: a frame with its name over its guts.
    const frame = document.createElement('section');
    frame.className = 'rack';
    frame.dataset['rack'] = n.rack.id;
    const head = document.createElement('header');
    const h3 = document.createElement('h3');
    h3.textContent = n.rack.name;
    head.appendChild(h3);
    frame.appendChild(head);
    frame.appendChild(box);
    return frame;
  };
  root.appendChild(build(tree));
}

/** Which zone of a card's box the pointer is in. */
export function zoneAt(rect: DOMRect, x: number, y: number): Zone {
  const fx = (x - rect.left) / Math.max(1, rect.width);
  const fy = (y - rect.top) / Math.max(1, rect.height);
  const edge = 0.28;
  if (fx < edge) return 'left';
  if (fx > 1 - edge) return 'right';
  if (fy < edge) return 'top';
  if (fy > 1 - edge) return 'bottom';
  return 'swap';
}

/** The named racks in a tree, outermost first. */
export function racks(n: LayoutNode): RackFrame[] {
  if (n.kind === 'card') return [];
  return [...(n.rack ? [n.rack] : []), ...n.children.flatMap(racks)];
}
