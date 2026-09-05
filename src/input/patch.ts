// The console's patch (SOFA.md §2, UX-007): which input goes where. Three
// inputs — the mic, in 1 (the floor), in 2 (other people) — and three places
// a signal can go: the record head (the cassette), the ears (hear), and the
// send (what you hand out). Switches, never faders: the engine sums, it does
// not mix. Pure; the Sources module wires it.
//
// Two pins are welded: in 1 is always heard (the floor is the instrument you
// are playing — its `hear` is the speakers themselves), and in 2 is NEVER
// sent — the one rule that keeps two people from echoing across a sofa or a
// station. The send carries what you did, not what you received.

export type Input = 'mic' | 'in1' | 'in2';
export type Dest = 'record' | 'hear' | 'send';
export const INPUTS: readonly Input[] = ['mic', 'in1', 'in2'];
export const DESTS: readonly Dest[] = ['record', 'hear', 'send'];

export interface PatchState {
  mic: { record: boolean; hear: boolean; send: boolean };
  in1: { record: boolean; send: boolean };
  in2: { record: boolean; hear: boolean };
}

/** As the console ships: everything records, nothing is heard back (feedback), the mic and the floor are sent. */
export const DEFAULT_PATCH: PatchState = {
  mic: { record: true, hear: false, send: true },
  in1: { record: true, send: true },
  in2: { record: true, hear: false },
};

/** Which pins exist. in 1 → hear and in 2 → send are welded, not switches. */
export function canPatch(input: Input, dest: Dest): boolean {
  if (input === 'in1' && dest === 'hear') return false;
  if (input === 'in2' && dest === 'send') return false;
  return true;
}

export function patched(state: PatchState, input: Input, dest: Dest): boolean {
  if (!canPatch(input, dest)) return false;
  const row = state[input] as Record<string, boolean>;
  return row[dest] === true;
}

/** A switch thrown; a welded pin is left alone. Returns a new state. */
export function setPatch(state: PatchState, input: Input, dest: Dest, on: boolean): PatchState {
  if (!canPatch(input, dest)) return state;
  return { ...state, [input]: { ...state[input], [dest]: on } };
}

/** The inputs that feed a place. The send never lists in 2. */
export function carries(state: PatchState, dest: Dest): Input[] {
  return INPUTS.filter((i) => patched(state, i, dest));
}

/** Read a saved patch back, holding it to the pins that exist. */
export function parsePatch(x: unknown): PatchState {
  if (!x || typeof x !== 'object') return DEFAULT_PATCH;
  const r = x as Partial<Record<Input, Partial<Record<Dest, unknown>>>>;
  const b = (input: Input, dest: Dest): boolean => {
    const v = r[input]?.[dest];
    const d = (DEFAULT_PATCH[input] as Record<string, boolean>)[dest] ?? false;
    return typeof v === 'boolean' ? v : d;
  };
  return {
    mic: { record: b('mic', 'record'), hear: b('mic', 'hear'), send: b('mic', 'send') },
    in1: { record: b('in1', 'record'), send: b('in1', 'send') },
    in2: { record: b('in2', 'record'), hear: b('in2', 'hear') },
  };
}
