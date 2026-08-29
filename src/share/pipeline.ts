// A take's journey to the link: render → preview → upload → wind the
// pointer → upload the full file → wind its pointer. The pointer is never
// wound before the bytes are confirmed at the URL, so a link never points
// at nothing. One take at a time; a failure is a state the row shows, not a
// silence.
import type { DeckController } from '@sk/audio/deck';
import type { TakeGroup } from '../cassette/takes';
import { encodePreview, PREVIEW_DECIMATE } from './preview';
import { sha256 } from './sha';
import { NoStoreError, putBlob } from './upload';
import type { Session } from '../spool/session';

export type ShareState =
  | { s: 'local' }
  | { s: 'rendering' }
  | { s: 'uploading'; what: 'preview' | 'plate'; attempt: number }
  | { s: 'preview' } // the preview is on the link; the plate is still going up
  | { s: 'shared' }
  | { s: 'failed'; why: string };

export interface ShareJob {
  key: string;
  group: TakeGroup;
  name: string;
  state: ShareState;
}

export class SharePipeline {
  private readonly jobs = new Map<string, ShareJob>();
  private running = false;
  private readonly queue: string[] = [];

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly session: () => Session | null,
    private readonly deck: () => DeckController | null,
    private readonly onState: (job: ShareJob) => void,
  ) {}

  stateOf(key: string): ShareState {
    return this.jobs.get(key)?.state ?? { s: 'local' };
  }

  /** Queue a take. Idempotent by key: a take already shared is not re-sent. */
  share(key: string, group: TakeGroup, name: string): void {
    const had = this.jobs.get(key);
    if (had && had.state.s !== 'failed' && had.state.s !== 'local') return;
    const job: ShareJob = { key, group, name, state: { s: 'local' } };
    this.jobs.set(key, job);
    this.queue.push(key);
    void this.pump();
  }

  private set(job: ShareJob, state: ShareState): void {
    job.state = state;
    this.onState(job);
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length > 0) {
        const key = this.queue.shift();
        const job = key !== undefined ? this.jobs.get(key) : undefined;
        if (job) await this.run(job);
      }
    } finally {
      this.running = false;
    }
  }

  private async run(job: ShareJob): Promise<void> {
    const session = this.session();
    const deck = this.deck();
    if (!session || !deck) {
      this.set(job, { s: 'failed', why: 'no session' });
      return;
    }
    try {
      this.set(job, { s: 'rendering' });
      const r = await deck.exportWav(job.group.start, job.group.stop);
      const wav = r.wav as ArrayBuffer;
      const preview = await encodePreview(this.ctx, wav);
      const previewSha = await sha256(await preview.arrayBuffer());
      const stamp = Date.now().toString(36);
      const up1 = await putBlob(`syrup/preview/${stamp}.wav`, preview, (n) =>
        this.set(job, { s: 'uploading', what: 'preview', attempt: n }),
      );
      const take = session.windTake({
        device: session.device,
        name: job.name,
        frames: r.frames,
        rate: deck.tape.sampleRate,
        stock: job.group.stock,
        preview: { url: up1.url, sha256: previewSha, bytes: up1.bytes },
        previewRate: Math.round(deck.tape.sampleRate / PREVIEW_DECIMATE),
      });
      this.set(job, { s: 'preview' });
      const wavSha = await sha256(wav);
      const up2 = await putBlob(`syrup/plate/${stamp}.wav`, new Blob([wav], { type: 'audio/wav' }), (n) =>
        this.set(job, { s: 'uploading', what: 'plate', attempt: n }),
      );
      session.windWav(take, { device: session.device, wav: { url: up2.url, sha256: wavSha, bytes: up2.bytes } });
      this.set(job, { s: 'shared' });
    } catch (err) {
      const why = err instanceof NoStoreError ? err.message : err instanceof Error ? err.message : String(err);
      this.set(job, { s: 'failed', why });
    }
  }
}
