// The Tapestry's shared model: one room's history plus the doors that
// peel off it. Two projections draw it — the record and the lanes.
export interface TapestryBead {
  at: number;
  kind: 'tick' | 'take' | 'door' | 'glint';
  /** take length, ms */
  dur?: number;
  color: string;
  gone: boolean;
}
export interface TapestrySpur {
  at: number;
  code: string;
  label: string;
  link: string;
  sealed: boolean;
  dir: 'child' | 'home';
}
export interface TapestryModel {
  t0: number;
  t1: number;
  room: string;
  /** the room's code — stable key for per-room remembering */
  code: string;
  beads: TapestryBead[];
  spurs: TapestrySpur[];
}
export interface WalkTarget {
  link: string;
  sealed: boolean;
  code: string;
}
export interface TapestryView {
  active: boolean;
  setModel(m: TapestryModel): void;
  frame(nowMs: number): void;
  onWalk: ((t: WalkTarget) => void) | null;
  /** Where a tap would land (CSS px) — for the harness. */
  walkPoints(): { x: number; y: number; code: string; sealed: boolean }[];
}
