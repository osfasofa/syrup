// The session: one spool, one link. Local-first and end-to-end encrypted by
// the spools SDK — the key rides in the link's fragment and never reaches a
// server; the relay sees sizes and timing, never content. A friend who opens
// the link holds their own complete copy and gets the takes as they upload.
//
// Reserved kinds (README): `take` — a take's metadata plus its preview
// pointer; `take:wav` — the full file, a child of its take, arriving later;
// `note` — a shout-out. Pointers are URL + sha256, never bytes.
import { newSpool, openSpool, type Entry, type Spool } from 'spools';

export interface Pointer {
  url: string;
  sha256: string;
  bytes: number;
}

export interface TakeData {
  /** Which device wound it — takes from this device are not "incoming". */
  device: string;
  name: string;
  frames: number;
  rate: number;
  /** rpm the plate was cut at. */
  origin?: number;
  /** The plate's identity: sha256 of the full file, known from the first entry. */
  sha256?: string;
  preview: Pointer;
  previewRate: number;
}

export interface WavData {
  device: string;
  wav: Pointer;
}

export const KIND_TAKE = 'take';
export const KIND_WAV = 'take:wav';
export const KIND_NOTE = 'note';

/** A stable id for this browser: the author of what it winds. */
export function deviceId(): string {
  const k = 'syrup.device';
  try {
    const v = localStorage.getItem(k);
    if (v) return v;
    const id = crypto.randomUUID().slice(0, 8);
    localStorage.setItem(k, id);
    return id;
  } catch {
    return 'anon';
  }
}

export class Session {
  readonly spool: Spool;
  readonly device = deviceId();

  private constructor(spool: Spool) {
    this.spool = spool;
  }

  /** Open the link in the URL, or start a fresh spool and put its link there. */
  static async start(): Promise<Session> {
    const hash = location.hash;
    let spool: Spool;
    if (hash.includes('spool=')) {
      spool = await openSpool(location.href, { author: deviceId() });
    } else {
      spool = await newSpool({ author: deviceId() });
      history.replaceState(null, '', spool.share());
    }
    return new Session(spool);
  }

  get link(): string {
    return this.spool.share();
  }

  get status(): string {
    return this.spool.status;
  }

  onChange(cb: () => void): () => void {
    const offEntry = this.spool.on('entry', cb);
    const offStatus = this.spool.on('status', cb);
    return () => {
      offEntry();
      offStatus();
    };
  }

  note(body: string): void {
    this.spool.wind({ kind: KIND_NOTE, body, data: { device: this.device } });
  }

  windTake(data: TakeData): Entry {
    return this.spool.wind({ kind: KIND_TAKE, data: data as unknown as Record<string, unknown> });
  }

  windWav(take: Entry, data: WavData): Entry {
    return this.spool.wind({ kind: KIND_WAV, parent: take.id, data: data as unknown as Record<string, unknown> });
  }

  /** Takes wound by other devices, newest last. */
  incoming(): Entry[] {
    return this.spool.entries.filter((e) => e.kind === KIND_TAKE && (e.data as TakeData | undefined)?.device !== this.device);
  }

  notes(): Entry[] {
    return this.spool.entries.filter((e) => e.kind === KIND_NOTE);
  }

  /** The full-file pointer for a take, if it has arrived. */
  static wavOf(take: Entry): Pointer | null {
    const child = take.children.find((c) => c.kind === KIND_WAV);
    return (child?.data as WavData | undefined)?.wav ?? null;
  }
}
