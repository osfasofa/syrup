// The listener: a cassette that is always recording the master and the
// inputs, from the first gesture until its side is full. Nothing you play is
// lost; a take is something you MARK afterwards — "keep the last 30 s" —
// over material already on tape, instant, no re-recording. Kept takes get
// the same verbs as any take (play, export, cut to a deck) and go to the
// link like any other.
//
// Sides: the deck's tape is six minutes. When a side fills the listener turns
// it — every keep not yet cut is cut to the crate, a fresh tape is opened,
// and it rolls on. "new side" turns it by hand. Sides stay on this device.
//
// The strip is a scope of the last half minute: "now" at the right edge,
// history flowing left, kept regions shaded. Its peaks are read from the
// bus in this thread — nothing is asked of the engine.
import type { DeckController } from '@sk/audio/deck';
import { BLOCK_FRAMES, XPORT } from '@sk/audio/tape-fmt.gen';
import { deleteTakes, putTake, type TakeDoc } from '@sk/storage/db';
import type { TakeGroup } from '../cassette/takes';
import { Picker } from '../ui/picker';
import { fmtBytes, forgetOldSides, sidesReport } from './sides';

export interface ListenerHost {
  resume(): void;
  error(msg: string): void;
  fmtTime(frames: number, sr: number): string;
  /** Cut a kept take: it becomes a plate in the crate. */
  cut(g: TakeGroup, name: string, deck: DeckController, trackMask: number): Promise<void>;
}

const LISTEN_KEY = 'syrup.listener.on';

/** Below this much tape left, the side is full. */
const SIDE_MARGIN_SECS = 5;

/** Seconds of history the strip shows. */
const STRIP_SECS = 30;
/** Peak samples per second kept for the strip. */
const STRIP_RATE = 50;

export class Listener {
  deck: DeckController | null = null;
  private kept: TakeDoc[] = [];
  private keptIds = new Set<string>();
  private rolling = false;
  private full = false;
  private playing: AudioBufferSourceNode | null = null;
  private readonly peaks: Float32Array;
  private readonly peakPos: Float64Array; // listener frame each peak was taken at
  private peakHead = 0;
  private readonly time = new Float32Array(2048);
  private readonly stripEl: HTMLCanvasElement;
  private readonly stripCx: CanvasRenderingContext2D;
  private readonly statusEl: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly picker: Picker<TakeDoc>;
  private readonly sideBtn: HTMLButtonElement;
  private readonly sideNote: HTMLElement;
  private sides = 1;
  private sideNo = 1;
  private turning = false;
  /** Off by default: nothing is written until the switch is thrown. */
  private enabled = false;
  private readonly listenBtn: HTMLButtonElement;
  private readonly forgetBtn: HTMLButtonElement;
  private readonly diskNote: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly ctx: AudioContext,
    private readonly analyser: AnalyserNode,
    private readonly host: ListenerHost,
  ) {
    const q = <T extends HTMLElement>(sel: string): T => {
      const e = root.querySelector<T>(sel);
      if (e === null) throw new Error(`listener is missing ${sel}`);
      return e;
    };
    this.stripEl = q<HTMLCanvasElement>('.strip');
    const cx = this.stripEl.getContext('2d');
    if (!cx) throw new Error('no 2d context');
    this.stripCx = cx;
    this.statusEl = q('.status');
    this.counterEl = q('.counter');
    this.picker = new Picker<TakeDoc>(q('.kept'), (t) => t.id, 'nothing kept yet — it is all on tape; keep what was good, after the fact');
    this.sideBtn = q<HTMLButtonElement>('.side');
    this.sideNote = q('.side-note');
    this.peaks = new Float32Array(STRIP_RATE * 6 * 60);
    this.peakPos = new Float64Array(this.peaks.length);
    for (const b of Array.from(root.querySelectorAll<HTMLButtonElement>('.keep'))) {
      b.addEventListener('click', () => void this.keep(Number(b.dataset['secs'])));
    }
    this.sideBtn.addEventListener('click', () => void this.newSide());
    this.listenBtn = q<HTMLButtonElement>('.listen');
    this.forgetBtn = q<HTMLButtonElement>('.forget-sides');
    this.diskNote = q('.disk-note');
    try {
      this.enabled = localStorage.getItem(LISTEN_KEY) === '1';
    } catch {
      this.enabled = false;
    }
    this.listenBtn.addEventListener('click', () => {
      this.enabled = !this.enabled;
      try {
        localStorage.setItem(LISTEN_KEY, this.enabled ? '1' : '0');
      } catch {
        /* fine */
      }
      this.paintSwitch();
      if (this.enabled) {
        this.host.resume();
        this.roll();
      } else {
        // Punch out first and let the take close; a STOP under an open take
        // parks the transport with the take still open (the cassette's side
        // turn waits the same way).
        const d = this.deck;
        this.rolling = false;
        if (d) {
          d.recordStop();
          setTimeout(() => {
            if (!this.enabled) d.stop();
          }, 400);
        }
      }
    });
    this.forgetBtn.addEventListener('click', () => void this.forgetSides());
    this.paintSwitch();
  }

  private paintSwitch(): void {
    this.listenBtn.classList.toggle('on', this.enabled);
    this.listenBtn.textContent = this.enabled ? 'listening' : 'listen';
    this.listenBtn.title = this.enabled
      ? 'stop listening — the tape holds what it has'
      : 'roll: keep the last minutes on tape, on this device';
  }

  /** Every side but this one goes: files, rows, journal, marks. */
  private async forgetSides(): Promise<void> {
    const d = this.deck;
    if (!d || this.turning) return;
    this.forgetBtn.disabled = true;
    try {
      const gone = await forgetOldSides(d);
      await this.countSides();
      this.statusEl.textContent = gone === 0 ? 'only this side is here' : `${String(gone)} side${gone === 1 ? '' : 's'} forgotten`;
    } catch (err) {
      this.host.error(err instanceof Error ? err.message : String(err));
    } finally {
      this.forgetBtn.disabled = false;
    }
  }

  attach(deck: DeckController): void {
    this.deck = deck;
    deck.monitor(false);
    this.loadKept();
    void this.countSides();
  }

  private async countSides(): Promise<void> {
    const d = this.deck;
    if (!d) return;
    const tapes = await d.listTapes();
    this.sides = tapes.length;
    this.sideNo = Math.max(1, tapes.findIndex((t) => t.id === d.tape.id) + 1);
    this.sideNote.textContent = `side ${String(this.sideNo)} of ${String(this.sides)}`;
    const rep = await sidesReport(d);
    this.forgetBtn.hidden = rep.count < 2;
    this.diskNote.textContent =
      rep.count < 2
        ? 'a side is six minutes, about 52 MB, on this device'
        : `${String(rep.count)} sides on this device, about 52 MB each${rep.bytes !== null ? ` — the site holds ${fmtBytes(rep.bytes)}` : ''}`;
  }

  private keptKey(): string {
    return `syrup.kept.${this.deck?.tape.id ?? ''}`;
  }

  private loadKept(): void {
    try {
      const ids = JSON.parse(localStorage.getItem(this.keptKey()) ?? '[]') as string[];
      this.keptIds = new Set(ids);
    } catch {
      this.keptIds = new Set();
    }
    void this.refresh();
  }

  private saveKept(): void {
    try {
      localStorage.setItem(this.keptKey(), JSON.stringify(Array.from(this.keptIds)));
    } catch {
      /* fine */
    }
  }

  /** Start rolling. Called from a gesture, once the context runs. */
  roll(): void {
    const d = this.deck;
    if (!d || !this.enabled || this.rolling || this.full) return;
    const s = d.status();
    if (s.recording) {
      this.rolling = true;
      return;
    }
    // Continue after whatever is already on the side — a reload mid-side.
    let start = 0;
    for (const c of d.tape.clips[0] ?? []) start = Math.max(start, c.stop);
    start = Math.ceil(start / BLOCK_FRAMES) * BLOCK_FRAMES;
    if (d.tape.lengthFrames - start < d.tape.sampleRate * SIDE_MARGIN_SECS) {
      this.full = true;
      return;
    }
    d.stop();
    d.seek(start);
    d.speed(1);
    d.arm(0b0001);
    d.record(0);
    this.rolling = true;
  }

  /** Mark the last `secs` seconds as a take. Instant: the audio is already on tape. */
  private async keep(secs: number): Promise<void> {
    const d = this.deck;
    if (!d) return;
    const s = d.status();
    const sr = d.tape.sampleRate;
    const stop = s.pos;
    const start = Math.max(0, stop - Math.round(secs * sr));
    if (stop - start < sr * 0.5) {
      this.host.error('nothing to keep yet — the listener has only just started');
      return;
    }
    const doc: TakeDoc = {
      id: crypto.randomUUID(),
      tapeId: d.tape.id,
      track: 0,
      start,
      stop,
      stock: d.tape.stockId,
      tsMs: Date.now(),
    };
    await putTake(d.db, doc);
    this.keptIds.add(doc.id);
    this.saveKept();
    await this.refresh();
    this.picker.choose(doc.id);
  }

  async refresh(): Promise<void> {
    const d = this.deck;
    if (!d) return;
    const all = await d.listTakes();
    this.kept = all.filter((t) => this.keptIds.has(t.id)).sort((a, b) => a.tsMs - b.tsMs);
    this.render();
  }

  repaint(): void {
    this.render();
  }

  private groupOf(t: TakeDoc): TakeGroup {
    return { track: 0, start: t.start, stop: t.stop, layers: 1, tsMs: t.tsMs, stock: t.stock, ids: [t.id] };
  }

  private render(): void {
    const d = this.deck;
    if (!d) return;
    const sr = d.tape.sampleRate;
    this.picker.set(
      this.kept.map((t, i) => ({
        value: t,
        name: `keep ${String(i + 1)}`,
        details: this.host.fmtTime(t.stop - t.start, sr),
        verbs: [
          { label: this.playing ? 'stop' : 'play', run: () => void this.play(t) },
          {
            label: 'cut',
            run: (b) => {
              b.disabled = true;
              b.textContent = 'cutting…';
              void this.host
                .cut(this.groupOf(t), `keep ${String(i + 1)}`, d, 0xf)
                .catch((err: unknown) => this.host.error(err instanceof Error ? err.message : String(err)))
                .finally(() => this.render());
            },
          },
          { label: 'forget', run: () => void this.forget(t) },
        ],
      })),
    );
  }

  private async play(t: TakeDoc): Promise<void> {
    if (this.playing) {
      this.playing.stop();
      this.playing = null;
      this.render();
      return;
    }
    const d = this.deck;
    if (!d) return;
    this.host.resume();
    try {
      const r = await d.exportWav(t.start, t.stop);
      const buf = await this.ctx.decodeAudioData(r.wav as ArrayBuffer);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.onended = () => {
        if (this.playing === src) this.playing = null;
        this.render();
      };
      src.start();
      this.playing = src;
      this.render();
    } catch (err) {
      this.host.error(err instanceof Error ? err.message : String(err));
    }
  }

  private async forget(t: TakeDoc): Promise<void> {
    const d = this.deck;
    if (!d) return;
    this.keptIds.delete(t.id);
    this.saveKept();
    await deleteTakes(d.db, [t.id]);
    await this.refresh();
  }

  /**
   * Turn the side: a fresh tape (the platform's newTape, pinned 7c5eea4) and
   * roll on. Nothing is wiped. Keeps are marks on the side being left, so
   * every keep not yet cut is cut to the crate first — nothing kept is lost.
   * Sides stay on this device (about 52 MB each) until `forget old sides`,
   * which is the listener's own housekeeping (./sides.ts).
   */
  private async newSide(): Promise<void> {
    const d = this.deck;
    if (!d || this.turning) return;
    this.turning = true;
    this.statusEl.textContent = 'turning the side…';
    try {
      d.recordStop();
      await new Promise((r) => setTimeout(r, 400));
      d.stop();
      for (const [i, t] of this.kept.entries()) {
        await this.host.cut(this.groupOf(t), `keep ${String(i + 1)} · side ${String(this.sideNo)}`, d, 0xf);
      }
      await d.newTape();
      this.keptIds.clear();
      this.saveKept();
      this.loadKept();
      this.peakHead = 0;
      this.peaks.fill(0);
      this.full = false;
      this.rolling = false;
      await this.countSides();
      this.roll();
    } catch (err) {
      this.host.error(err instanceof Error ? err.message : String(err));
    } finally {
      this.turning = false;
    }
  }

  /** Once per frame: sample the bus, watch the side, draw the strip. */
  frame(): void {
    const d = this.deck;
    if (!d) return;
    d.tick();
    const s = d.status();
    this.counterEl.textContent = this.host.fmtTime(s.pos, s.sampleRate);
    // A peak from the bus, tagged with where the listener is.
    this.analyser.getFloatTimeDomainData(this.time);
    let pk = 0;
    for (let i = 0; i < this.time.length; i += 1) {
      const v = Math.abs(this.time[i] ?? 0);
      if (v > pk) pk = v;
    }
    if (s.recording) {
      const idx = this.peakHead % this.peaks.length;
      this.peaks[idx] = pk;
      this.peakPos[idx] = s.pos;
      this.peakHead += 1;
    }
    // The side: rolling, or full.
    const left = d.tape.lengthFrames - s.pos;
    if (this.rolling && !s.recording && s.state !== XPORT.COUNT_IN) {
      // The deck punched out on its own: the side is full.
      this.rolling = false;
      this.full = left < s.sampleRate * 5;
    }
    // A full side turns itself: keeps are cut to the crate on the way.
    if (this.full && this.enabled && !this.turning) void this.newSide();
    this.sideBtn.hidden = this.full || this.turning;
    if (!this.turning) {
      this.statusEl.textContent = s.dead
        ? 'the audio engine died — reload'
        : s.recording
          ? `● listening · ${this.host.fmtTime(left, s.sampleRate)} left on this side`
          : this.enabled
            ? 'touch anything to start listening'
            : 'off — tap listen to keep the last minutes on tape';
    }
    this.drawStrip(s.pos, s.sampleRate);
  }

  private drawStrip(pos: number, sr: number): void {
    const c = this.stripEl;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = this.stripCx;
    g.clearRect(0, 0, w, h);
    const span = STRIP_SECS * sr;
    const x0 = pos - span;
    // Kept regions in view, shaded.
    for (const t of this.kept) {
      if (t.stop < x0) continue;
      const a = Math.max(0, ((t.start - x0) / span) * w);
      const b = Math.min(w, ((t.stop - x0) / span) * w);
      g.fillStyle = 'rgba(160, 90, 214, 0.18)';
      g.fillRect(a, 0, b - a, h);
    }
    // The peaks: newest at the right.
    g.fillStyle = 'rgba(200, 150, 240, 0.85)';
    const n = Math.min(this.peakHead, this.peaks.length);
    for (let k = 0; k < n; k += 1) {
      const idx = (this.peakHead - 1 - k + this.peaks.length) % this.peaks.length;
      const p = this.peakPos[idx] ?? 0;
      if (p < x0) break;
      const x = ((p - x0) / span) * w;
      const v = this.peaks[idx] ?? 0;
      const hh = Math.max(1, v * h * 0.95);
      g.fillRect(x - 1, (h - hh) / 2, 2, hh);
    }
    // Now.
    g.fillStyle = '#e5533d';
    g.fillRect(w - 2, 0, 2, h);
  }
}
