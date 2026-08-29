// The receiving side: takes other devices wound into the session. Each is a
// row that fills in — ghost (pointer known, nothing fetched), preview (the
// low-fi file verified and playable), full (the plate verified and cuttable
// to a deck). Bytes are verified against the sha256 the pointer carries; a
// mismatch is said, not played.
import type { Entry } from 'spools';
import { Session, type Pointer, type TakeData } from '../spool/session';
import { sha256 } from './sha';

export type IncomingState = 'ghost' | 'fetching' | 'preview' | 'full' | 'corrupt' | 'unreachable';

export interface IncomingTake {
  entry: Entry;
  data: TakeData;
  state: IncomingState;
  previewBuffer: AudioBuffer | null;
  plate: File | null;
}

async function fetchVerified(p: Pointer): Promise<ArrayBuffer | 'corrupt' | 'unreachable'> {
  try {
    const res = await fetch(p.url, { mode: 'cors' });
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
    private readonly onChange: () => void,
  ) {}

  list(): IncomingTake[] {
    return Array.from(this.rows.values());
  }

  /** Reconcile with the session's incoming takes; fetch what is new. */
  sync(session: Session): void {
    for (const e of session.incoming()) {
      let row = this.rows.get(e.id);
      if (!row) {
        row = { entry: e, data: e.data as unknown as TakeData, state: 'ghost', previewBuffer: null, plate: null };
        this.rows.set(e.id, row);
        void this.fetchPreview(row);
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
      // The preview still plays; only the plate is missing. Say so.
      row.state = got === 'corrupt' ? 'corrupt' : 'preview';
      this.onChange();
      return;
    }
    row.plate = new File([got], `${row.data.name}.wav`, { type: 'audio/wav' });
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
