// The crate: the one shelf. Three sections — the factory records, the
// plates cut here, the plates arriving from the link — one list, one
// picker per deck. A plate on its way from the link is on the shelf as a
// ghost until its bytes are here.
import type { BankRecord } from './bank';
import { listPlates, plateAudio, type Plate } from './store';
import type { IncomingTake } from '../share/incoming';

export type CrateItem =
  | { kind: 'record'; record: BankRecord }
  | { kind: 'plate'; plate: Plate }
  | { kind: 'ghost'; incoming: IncomingTake };

export function crateKey(it: CrateItem): string {
  return it.kind === 'record' ? `r:${it.record.id}` : it.kind === 'plate' ? `p:${it.plate.sha256}` : `g:${it.incoming.entry.id}`;
}

export function crateName(it: CrateItem): string {
  return it.kind === 'record' ? it.record.name : it.kind === 'plate' ? it.plate.name : it.incoming.data.name;
}

export class Crate {
  private records: BankRecord[] = [];
  private plates: Plate[] = [];
  private ghosts: IncomingTake[] = [];
  private readonly listeners = new Set<() => void>();

  onChange(cb: () => void): void {
    this.listeners.add(cb);
  }

  private changed(): void {
    for (const cb of this.listeners) cb();
  }

  setRecords(r: BankRecord[]): void {
    this.records = r;
    this.changed();
  }

  /** Incoming takes that are not (yet) plates here. */
  setGhosts(rows: IncomingTake[]): void {
    this.ghosts = rows.filter((r) => r.state !== 'full');
    this.changed();
  }

  /** Every plate here, newest last — for the pipeline's re-queue. */
  get all(): readonly Plate[] {
    return this.plates;
  }

  has(sha256: string): boolean {
    return this.plates.some((p) => p.sha256 === sha256);
  }

  async refresh(): Promise<void> {
    this.plates = await listPlates();
    this.ghosts = this.ghosts.filter((r) => r.state !== 'full' && !(r.plateSha && this.has(r.plateSha)));
    this.changed();
  }

  list(): CrateItem[] {
    // A history: the newest plate first, whatever is on its way next, the
    // bank's records at the back.
    const plates = [...this.plates].sort((a, b) => b.createdAt - a.createdAt);
    return [
      ...plates.map((plate): CrateItem => ({ kind: 'plate', plate })),
      ...this.ghosts.map((incoming): CrateItem => ({ kind: 'ghost', incoming })),
      ...this.records.map((record): CrateItem => ({ kind: 'record', record })),
    ];
  }

  get mine(): Plate[] {
    return this.plates.filter((p) => p.source === 'mine');
  }

  /** The audio of a shelf item as a file, for a deck. Null for a ghost. */
  async fileOf(it: CrateItem): Promise<File | null> {
    if (it.kind === 'record') {
      const res = await fetch(it.record.file);
      if (!res.ok) throw new Error(`${it.record.name}: HTTP ${String(res.status)}`);
      return new File([await res.blob()], `${it.record.id}.wav`, { type: 'audio/wav' });
    }
    if (it.kind === 'plate') {
      const audio = await plateAudio(it.plate.sha256);
      return audio ? new File([audio], `${it.plate.name}.wav`, { type: 'audio/wav' }) : null;
    }
    return null;
  }
}
