// The takes surface over the cassette's multitrack deck. A "take" the user
// sees is a group of TakeDoc layers occupying one region of the tape; overdub
// sums, so a second pass over the same region is another layer of the same
// take. Ported from the platform's recorder (its src/reel/takes.ts, outside
// this product's import jurisdiction) — the same grouping, because the same
// deck semantics produce it.
import type { TakeDoc } from '@sk/storage/db';

export interface TakeGroup {
  track: number;
  start: number;
  stop: number;
  /** Recording passes summed into this region. */
  layers: number;
  /** When the first layer was captured. */
  tsMs: number;
  /** The stock that printed the first layer (display only). */
  stock: number;
  ids: string[];
}

/** Union overlapping-or-touching docs on the same track into display groups. */
export function groupTakes(docs: TakeDoc[]): TakeGroup[] {
  const sorted = [...docs].sort((a, b) => a.track - b.track || a.start - b.start || a.tsMs - b.tsMs);
  const groups: TakeGroup[] = [];
  for (const d of sorted) {
    const g = groups[groups.length - 1];
    if (g && g.track === d.track && d.start <= g.stop) {
      g.stop = Math.max(g.stop, d.stop);
      g.layers += 1;
      g.tsMs = Math.min(g.tsMs, d.tsMs);
      g.ids.push(d.id);
    } else {
      groups.push({ track: d.track, start: d.start, stop: d.stop, layers: 1, tsMs: d.tsMs, stock: d.stock, ids: [d.id] });
    }
  }
  return groups.sort((a, b) => a.start - b.start);
}

/** First tape frame with nothing recorded after it, block-aligned by the caller. */
export function nextFreeFrame(groups: TakeGroup[]): number {
  let end = 0;
  for (const g of groups) end = Math.max(end, g.stop);
  return end;
}

export const STOCK_NAMES: Record<number, string> = { 0: 'quartz', 1: 'bronze', 2: 'shell', 255: 'raw' };
