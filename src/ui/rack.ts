// The rack as a value (UX-006): the arrangement of a room's modules — which
// cards, how tiled, which hidden or folded — as one plain object that can
// be wound into the room, kept in a satchel, offered in a chat, and applied
// to a desk. Pure: no DOM, no spool; the session winds it, the stage paints
// it, and this module says what it is and how a policy treats it.
//
// A room is MINTED with a policy that never changes (to change it, fork):
//   shared  the room has one rack; every move by anyone moves everyone.
//   seed    the room's rack seats you on your first visit; after that your
//           desk in that room is yours, unless you follow the room or a
//           person (the trust step).
//   offer   the room's rack is an offer; nothing is adopted until you apply
//           it by hand.
// A room from before there were mints has no policy and behaves as `offer`
// until someone with the key mints it.
//
// Locks are never part of a rack: a lock is one hand's refusal to lift a
// card, not a fact about the room.
import { leaves, reconcile, type LayoutNode, type LayoutState } from './layout';

export type RackPolicy = 'shared' | 'seed' | 'offer';
export const POLICIES: readonly RackPolicy[] = ['shared', 'seed', 'offer'];

export function isPolicy(x: unknown): x is RackPolicy {
  return x === 'shared' || x === 'seed' || x === 'offer';
}

/** What a rack says: the tree, the cards put away, the cards folded to their headers. */
export interface RackPreset {
  v: 1;
  tree: LayoutNode;
  hidden: string[];
  minimised: string[];
}

/** The desk as a rack: a deep copy, locks left behind. */
export function snapshot(st: LayoutState): RackPreset {
  return { v: 1, tree: clone(st.tree), hidden: [...st.hidden], minimised: [...st.minimised] };
}

function clone(n: LayoutNode): LayoutNode {
  return JSON.parse(JSON.stringify(n)) as LayoutNode;
}

function isNode(x: unknown): x is LayoutNode {
  if (!x || typeof x !== 'object') return false;
  const n = x as { kind?: unknown; id?: unknown; dir?: unknown; children?: unknown };
  if (n.kind === 'card') return typeof n.id === 'string' && n.id.length > 0;
  if (n.kind === 'split') {
    if (n.dir !== 'row' && n.dir !== 'col') return false;
    return Array.isArray(n.children) && n.children.length > 0 && n.children.every(isNode);
  }
  return false;
}

function ids(x: unknown, known: string[]): string[] {
  if (!Array.isArray(x)) return [];
  const out: string[] = [];
  for (const v of x) if (typeof v === 'string' && known.includes(v) && !out.includes(v)) out.push(v);
  return out;
}

/**
 * A rack from anywhere — the room, a satchel, another build — held to this
 * build's cards. A card this build does not have is dropped leaf by leaf
 * (never voiding the whole rack: a friend's newer desk still seats you); a
 * card the rack never met starts hidden; garbage is null.
 */
export function parseRack(x: unknown, known: string[]): RackPreset | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as { v?: unknown; tree?: unknown; hidden?: unknown; minimised?: unknown };
  if (r.v !== 1 || !isNode(r.tree)) return null;
  const st = reconcile({ tree: clone(r.tree), hidden: ids(r.hidden, known), minimised: ids(r.minimised, known), locked: [] }, known, { dropUnknown: true });
  if (!st) return null;
  return { v: 1, tree: st.tree, hidden: st.hidden, minimised: st.minimised };
}

/** A rack on a desk: the desk's locks are kept (a lock is this hand's). */
export function applyRack(p: RackPreset, current: LayoutState): LayoutState {
  return { tree: clone(p.tree), hidden: [...p.hidden], minimised: [...p.minimised], locked: [...current.locked] };
}

/** The same arrangement, whatever the order the sets were written in. */
export function sameRack(a: RackPreset | null | undefined, b: RackPreset | null | undefined): boolean {
  if (!a || !b) return a === b;
  return canon(a) === canon(b);
}

function canon(p: RackPreset): string {
  return JSON.stringify({ t: p.tree, h: [...p.hidden].sort(), m: [...p.minimised].sort() });
}

/** What this device remembers about a room, per browser. */
export interface RackMem {
  /** The room's rack has seated this device once (seed). */
  visited: boolean;
  /** Whose rack this device follows: the room's, a device id, or nobody. */
  follow: null | 'room' | string;
  /** This device's desk in this room (seed), and its locks (seed, shared). */
  local?: LayoutState;
}

export const RACK_MEM_KEY = 'syrup.rack.v1';
export const EMPTY_MEM: RackMem = { visited: false, follow: null };

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function store(s: Store | null | undefined): Store | null {
  if (s) return s;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadRackMem(code: string, known: string[], s?: Store | null): RackMem {
  const st = store(s);
  if (!st) return { ...EMPTY_MEM };
  try {
    const raw = st.getItem(`${RACK_MEM_KEY}.${code}`);
    if (!raw) return { ...EMPTY_MEM };
    const m = JSON.parse(raw) as Partial<RackMem>;
    const local = m.local && typeof m.local === 'object' ? reconcile({ ...(m.local as LayoutState), locked: Array.isArray(m.local.locked) ? m.local.locked : [] }, known, { dropUnknown: true }) : null;
    return {
      visited: m.visited === true,
      follow: m.follow === 'room' || (typeof m.follow === 'string' && m.follow.length > 0) ? m.follow : null,
      ...(local ? { local } : {}),
    };
  } catch {
    return { ...EMPTY_MEM };
  }
}

export function saveRackMem(code: string, mem: RackMem, s?: Store | null): void {
  const st = store(s);
  if (!st) return;
  try {
    st.setItem(`${RACK_MEM_KEY}.${code}`, JSON.stringify(mem));
  } catch {
    /* fine */
  }
}

/** What the room says about its rack, read off the spool. */
export interface RoomRack {
  /** null: unminted (behaves as offer). */
  policy: RackPolicy | null;
  /** The rack as minted. */
  preset: RackPreset | null;
  /** The live rack (the newest not crossed out), if anyone has moved it. */
  live: RackPreset | null;
  /** Racks people in the room are showing (seed/offer: their own desks), by device. */
  shown?: Record<string, RackPreset>;
}

export type Source = 'personal' | 'mine-in-room' | 'room-live' | 'room-preset' | 'followed';

export interface Resolved {
  layout: LayoutState;
  source: Source;
  mem: RackMem;
}

/**
 * The desk to paint for a room, and what to remember. `personal` is the
 * browser's own desk (untouched by any room); `mem` is what this device
 * remembers of the room. Pure: the caller saves `mem` and paints `layout`.
 */
export function resolve(room: RoomRack, mem: RackMem, personal: LayoutState): Resolved {
  const policy = room.policy ?? 'offer';
  const roomRack = room.live ?? room.preset;
  if (policy === 'offer') return { layout: personal, source: 'personal', mem };
  if (policy === 'shared') {
    const base = mem.local ?? personal;
    if (!roomRack) return { layout: { ...personal, locked: [...base.locked] }, source: 'personal', mem };
    return { layout: applyRack(roomRack, base), source: room.live ? 'room-live' : 'room-preset', mem };
  }
  // seed
  let m = mem;
  if (!m.visited || !m.local) {
    const seated = roomRack ? applyRack(roomRack, personal) : { ...personal, tree: clone(personal.tree) };
    m = { ...m, visited: true, local: seated };
    return { layout: seated, source: roomRack ? (room.live ? 'room-live' : 'room-preset') : 'personal', mem: m };
  }
  if (m.follow === 'room' && roomRack) {
    const followed = applyRack(roomRack, m.local);
    return { layout: followed, source: room.live ? 'room-live' : 'room-preset', mem: { ...m, local: followed } };
  }
  if (m.follow && m.follow !== 'room') {
    const theirs = room.shown?.[m.follow];
    if (theirs) {
      const followed = applyRack(theirs, m.local);
      return { layout: followed, source: 'followed', mem: { ...m, local: followed } };
    }
  }
  return { layout: m.local, source: 'mine-in-room', mem: m };
}

/** What a move on this desk should do, by policy. */
export interface MoveEffect {
  /** Save the personal desk (offer / unminted). */
  personal: boolean;
  /** Save the room memory's desk (seed) or its locks (shared). */
  memory: boolean;
  /** Tell the room, through presence, what this desk looks like (seed). */
  hello: boolean;
  /** Wind the rack into the room (shared). */
  wind: RackPreset | null;
}

export function onMove(policy: RackPolicy | null, layout: LayoutState): MoveEffect {
  switch (policy ?? 'offer') {
    case 'offer':
      return { personal: true, memory: false, hello: false, wind: null };
    case 'seed':
      return { personal: false, memory: true, hello: true, wind: null };
    case 'shared':
      return { personal: false, memory: true, hello: false, wind: snapshot(layout) };
  }
}

/** A rack wound into the room by someone: is it ours to paint? */
export function onRemoteRack(policy: RackPolicy | null, mem: RackMem, byMe: boolean): 'apply' | 'ignore' {
  switch (policy ?? 'offer') {
    case 'offer':
      return 'ignore';
    case 'seed':
      return mem.follow === 'room' ? 'apply' : 'ignore';
    case 'shared':
      return byMe ? 'ignore' : 'apply';
  }
}

/** A person's shown rack changed: is it ours to paint? */
export function onPeerRack(policy: RackPolicy | null, mem: RackMem, device: string): 'apply' | 'ignore' {
  return (policy ?? 'offer') === 'seed' && mem.follow === device ? 'apply' : 'ignore';
}

/** The order of pages a rack gives a phone (the tree's leaves). */
export function pageOrder(p: RackPreset): string[] {
  return leaves(p.tree).filter((id) => !p.hidden.includes(id));
}
