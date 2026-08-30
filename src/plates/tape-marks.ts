// The tape on a record — its four kept loops — as data that can travel.
// Marks are stored per record key (`syrup.loops.<key>`) as frames from the
// clip's start, at the record's own rate; a plate that goes out on the link
// carries them, and a plate that arrives brings them — unless the listener
// already taped that record themselves, in which case theirs stand.
export type LoopMark = { in: number; out: number } | null;
export type LoopMarks = LoopMark[];

export function marksKey(recordKey: string): string {
  return `syrup.loops.${recordKey}`;
}

export function loadMarks(recordKey: string): LoopMarks | null {
  try {
    const raw = JSON.parse(localStorage.getItem(marksKey(recordKey)) ?? 'null') as LoopMarks | null;
    if (!Array.isArray(raw)) return null;
    const out: LoopMarks = [null, null, null, null];
    for (let i = 0; i < 4; i += 1) {
      const l = raw[i];
      if (l && Number.isFinite(l.in) && Number.isFinite(l.out) && l.out > l.in && l.in >= 0) out[i] = { in: Math.round(l.in), out: Math.round(l.out) };
    }
    return out.some((l) => l !== null) ? out : null;
  } catch {
    return null;
  }
}

export function saveMarks(recordKey: string, marks: LoopMarks): void {
  try {
    localStorage.setItem(marksKey(recordKey), JSON.stringify(marks.slice(0, 4)));
  } catch {
    /* fine */
  }
}

export function hasMarks(recordKey: string): boolean {
  return loadMarks(recordKey) !== null;
}
