// A plate's journey to the link: preview → upload → wind the pointer → upload
// the plate → wind its pointer. The pointer is never wound before the bytes
// are confirmed at the URL, so a link never points at nothing. One plate at
// a time; a failure is a state the crate shows, not a silence.
import { encodePreview, PREVIEW_DECIMATE } from './preview';
import { loadMarks } from '../plates/tape-marks';
import { sha256 } from './sha';
import { NoStoreError, putBlob } from './upload';
import type { Session } from '../spool/session';
import { plateAudio, updatePlate, type Plate } from '../plates/store';

export type ShareState =
  | { s: 'local' }
  | { s: 'rendering' }
  | { s: 'uploading'; what: 'preview' | 'plate'; attempt: number }
  | { s: 'preview' } // the preview is on the link; the plate is still going up
  | { s: 'shared' }
  | { s: 'failed'; why: string };

export interface ShareJob {
  plate: Plate;
  state: ShareState;
}

export class SharePipeline {
  private readonly jobs = new Map<string, ShareJob>();
  private running = false;
  private readonly queue: string[] = [];

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly session: () => Session | null,
    private readonly onState: (job: ShareJob) => void,
  ) {}

  /** Is anything still on its way up? The page should not be left yet. */
  get busy(): boolean {
    for (const j of this.jobs.values()) {
      if (j.state.s === 'rendering' || j.state.s === 'uploading' || j.state.s === 'preview') return true;
    }
    return false;
  }

  stateOf(sha256: string): ShareState {
    const j = this.jobs.get(sha256);
    return j ? j.state : { s: 'local' };
  }

  /** Queue a plate. Idempotent by identity: a plate already on the link is not re-sent. */
  share(plate: Plate): void {
    const had = this.jobs.get(plate.sha256);
    if (had && had.state.s !== 'failed' && had.state.s !== 'local') return;
    if (plate.url) {
      this.jobs.set(plate.sha256, { plate, state: { s: 'shared' } });
      return;
    }
    this.jobs.set(plate.sha256, { plate, state: { s: 'local' } });
    this.queue.push(plate.sha256);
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
    if (!session) {
      this.set(job, { s: 'failed', why: 'no session' });
      return;
    }
    const plate = job.plate;
    try {
      this.set(job, { s: 'rendering' });
      const audio = await plateAudio(plate.sha256);
      if (!audio) throw new Error('the plate is gone from this device');
      const wav = await audio.arrayBuffer();
      const preview = await encodePreview(this.ctx, wav);
      const previewSha = await sha256(await preview.arrayBuffer());
      const stamp = plate.sha256.slice(0, 12);
      const up1 = await putBlob(`syrup/preview/${stamp}.wav`, preview, (n) =>
        this.set(job, { s: 'uploading', what: 'preview', attempt: n }),
      );
      const previewRate = Math.round(plate.rate / PREVIEW_DECIMATE);
      const take = session.windTake({
        device: session.device,
        who: session.who,
        name: plate.name,
        frames: plate.frames,
        rate: plate.rate,
        origin: plate.origin,
        sha256: plate.sha256,
        preview: { url: up1.url, sha256: previewSha, bytes: up1.bytes },
        previewRate,
        loops: loadMarks(`p:${plate.sha256}`) ?? undefined,
        voice: plate.voice === true ? true : undefined,
      });
      await updatePlate(plate.sha256, { preview: { url: up1.url, sha256: previewSha, bytes: up1.bytes, rate: previewRate } });
      this.set(job, { s: 'preview' });
      const up2 = await putBlob(`syrup/plate/${stamp}.wav`, new Blob([wav], { type: 'audio/wav' }), (n) =>
        this.set(job, { s: 'uploading', what: 'plate', attempt: n }),
      );
      session.windWav(take, { device: session.device, wav: { url: up2.url, sha256: plate.sha256, bytes: up2.bytes } });
      await updatePlate(plate.sha256, { url: up2.url });
      this.set(job, { s: 'shared' });
    } catch (err) {
      const why = err instanceof NoStoreError ? err.message : err instanceof Error ? err.message : String(err);
      this.set(job, { s: 'failed', why });
    }
  }
}
