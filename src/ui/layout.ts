// The stage: cards tiled like windows a window manager arranges for you.
//
// The layout is a tree of splits — a row is cards side by side, a column is
// cards stacked — with a card at every leaf. Dragging a card over another
// shows the zone it would land in (left, right, above, below, or on top to
// swap) and dropping there splits the target's leaf; removing a card
// collapses splits with one child. The tree is saved per browser and the
// default is the desk layout: A | cassette / crate / listener / crossfader | B.
//
// Arranging is opt-in (the footer's switch): with it off nothing here reacts
// to a hand, so a platter is always a platter.

export type Zone = 'left' | 'right' | 'top' | 'bottom' | 'swap';

export type LayoutNode = { kind: 'split'; dir: 'row' | 'col'; children: LayoutNode[] } | { kind: 'card'; id: string };

export const DEFAULT_LAYOUT: LayoutNode = {
  kind: 'split',
  dir: 'row',
  children: [
    { kind: 'card', id: 'deck-a' },
    {
      kind: 'split',
      dir: 'col',
      children: [
        { kind: 'card', id: 'cassette' },
        { kind: 'card', id: 'crate' },
        { kind: 'card', id: 'session' },
        { kind: 'card', id: 'listener' },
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
}

export function loadLayout(known: string[]): LayoutState {
  // A known card the tree does not carry starts hidden (new cards arrive
  // quietly; the panel spindle lights the way to them).
  const fallback: LayoutState = {
    tree: clone(DEFAULT_LAYOUT),
    minimised: [],
    hidden: known.filter((k) => !leaves(DEFAULT_LAYOUT).includes(k)),
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const st = JSON.parse(raw) as LayoutState;
    const ids = leaves(st.tree);
    // Every known card must appear exactly once; one the save has never
    // met joins the hidden list rather than voiding the whole layout.
    const seen = new Set(ids);
    if (ids.length !== seen.size) return fallback;
    for (const id of known) if (!seen.has(id) && !st.hidden.includes(id)) st.hidden = [...st.hidden, id];
    for (const id of ids) if (!known.includes(id)) return fallback;
    return st;
  } catch {
    return fallback;
  }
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
  if (children.length === 1) return children[0] ?? null;
  return { kind: 'split', dir: n.dir, children };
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
    return { kind: 'split', dir: n.dir, children };
  }
  return { kind: 'split', dir: n.dir, children: n.children.map((c) => insert(c, target, id, zone)) };
}

export function swap(n: LayoutNode, a: string, b: string): LayoutNode {
  if (n.kind === 'card') return n.id === a ? { kind: 'card', id: b } : n.id === b ? { kind: 'card', id: a } : n;
  return { kind: 'split', dir: n.dir, children: n.children.map((c) => swap(c, a, b)) };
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
    return box;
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
