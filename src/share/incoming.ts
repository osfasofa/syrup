// The receiving side: plates other devices cut into the session. Each is a
// row in the crate that fills in — ghost (pointer known, nothing fetched),
// preview (the low-fi file verified and playable), full (the plate verified
// and stored here, a plate like any other). Bytes are verified against the
// sha256 the pointer carries; a mismatch is said, not played.
import type { Entry } from 'spools';
import { Session, type Pointer, type TakeData } from '../spool/session';
import { sha256 } from './sha';
import { putPlate, type Plate } from '../plates/store';
import { hasMarks, saveMarks } from '../plates/tape-marks';

export type IncomingState = 'ghost' | 'fetching' | 'preview' | 'full' | 'corrupt' | 'unreachable';

export interface IncomingTake {
  entry: Entry;
  data: TakeData;
  state: IncomingState;
  previewBuffer: AudioBuffer | null;
  /** The plate's identity, once known (the take entry carries it). */
  plateSha: string | null;
  /** Set once the plate is stored here. */
  plate: Plate | null;
}

/** The store is private: a blob URL is an identity, not a door. The door is
 *  a short-lived presigned GET from our own route, minted per fetch. The
 *  bytes are still verified against the pointer's sha256 either way. */
async function resolveUrl(url: string): Promise<string> {
  const u = new URL(url);
  if (!u.hostname.endsWith('.blob.vercel-storage.com')) return url;
  const pathname = decodeURIComponent(u.pathname.replace(/^\//, ''));
  const res = await fetch('/api/blob', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'syrup.presign-get', pathname }),
  });
  if (!res.ok) throw new Error(`presign ${String(res.status)}`);
  const j = (await res.json()) as { url?: string };
  if (!j.url) throw new Error('no presigned url');
  return j.url;
}

/** Fetch a pointed-at file through the presign door and verify it — the
 *  spool head reads with the same eyes the incoming pipeline uses. */
export async function fetchTakeWav(p: { url: string; sha256: string }): Promise<ArrayBuffer | null> {
  const got = await fetchVerified(p as Pointer);
  return typeof got === 'string' ? null : got;
}

async function fetchVerified(p: Pointer): Promise<ArrayBuffer | 'corrupt' | 'unreachable'> {
  try {
    const res = await fetch(await resolveUrl(p.url), { mode: 'cors' });
    if (!res.ok) return 'unreachable';
    const bytes = await res.arrayBuffer();
    if ((await sha256(bytes)) !== p.sha256) return 'corrupt';
    return bytes;
  } catch {
    return 'unreachable';
  }
}

export class Incoming {
  private readonly rows = new Map<string, IncomingTake>();
  private playing: AudioBufferSourceNode | null = null;

  constructor(
    private readonly ctx: AudioContext,
    private readonly have: (sha256: string) => boolean,
    private readonly onChange: () => void,
  ) {}

  list(): IncomingTake[] {
    return Array.from(this.rows.values());
  }

  /** Reconcile with the session's incoming takes; fetch what is new. */
  sync(session: Session): void {
    for (const e of session.incoming()) {
      let row = this.rows.get(e.id);
      // A take someone forgot is history, not a download: no new fetch
      // starts for it. What already arrived stays.
      if (!row && Session.goneOf(e)) continue;
      if (!row) {
        const data = e.data as unknown as TakeData;
        row = { entry: e, data, state: 'ghost', previewBuffer: null, plateSha: data.sha256 ?? null, plate: null };
        this.rows.set(e.id, row);
        if (row.plateSha && this.have(row.plateSha)) {
          row.state = 'full'; // already here — cut on this device, or arrived before
        } else {
          void this.fetchPreview(row);
        }
      }
      if (row.state === 'preview' && !row.plate && Session.wavOf(e)) void this.fetchPlate(row);
    }
    this.onChange();
  }

  private async fetchPreview(row: IncomingTake): Promise<void> {
    row.state = 'fetching';
    this.onChange();
    const got = await fetchVerified(row.data.preview);
    if (got === 'corrupt' || got === 'unreachable') {
      row.state = got;
      this.onChange();
      return;
    }
    try {
      row.previewBuffer = await this.ctx.decodeAudioData(got);
      row.state = 'preview';
    } catch {
      row.state = 'corrupt';
    }
    this.onChange();
    if (Session.wavOf(row.entry)) void this.fetchPlate(row);
  }

  private async fetchPlate(row: IncomingTake): Promise<void> {
    const p = Session.wavOf(row.entry);
    if (!p || row.plate) return;
    const got = await fetchVerified(p);
    if (got === 'corrupt' || got === 'unreachable') {
      row.state = got === 'corrupt' ? 'corrupt' : 'preview';
      this.onChange();
      return;
    }
    const plate: Plate = {
      sha256: p.sha256,
      name: row.data.name,
      origin: row.data.origin ?? 45,
      source: 'link',
      device: row.data.device,
      who: row.data.who,
      frames: row.data.frames,
      rate: row.data.rate,
      bytes: got.byteLength,
      createdAt: row.entry.createdAt,
      url: p.url,
      preview: { ...row.data.preview, rate: row.data.previewRate },
      voice: row.data.voice === true ? true : undefined,
    };
    await putPlate(plate, new Blob([got], { type: 'audio/wav' }));
    // The sender's tape comes with the record — unless this device already
    // taped it, in which case its own marks stand.
    if (row.data.loops && !hasMarks(`p:${p.sha256}`)) saveMarks(`p:${p.sha256}`, row.data.loops);
    row.plate = plate;
    row.state = 'full';
    this.onChange();
  }

  /** Play the preview through the speakers; a second call stops it. */
  playPreview(row: IncomingTake): boolean {
    if (this.playing) {
      this.playing.stop();
      this.playing = null;
      return false;
    }
    if (!row.previewBuffer) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = row.previewBuffer;
    src.connect(this.ctx.destination);
    src.onended = () => {
      if (this.playing === src) this.playing = null;
      this.onChange();
    };
    src.start();
    this.playing = src;
    return true;
  }

  get isPlaying(): boolean {
    return this.playing !== null;
  }
}
