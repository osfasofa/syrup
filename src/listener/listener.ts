// The listener: a cassette that is always recording the master and the
// inputs, from the first gesture until its side is full. Nothing you play is
// lost; a take is something you MARK afterwards — "keep the last 30 s" —
// over material already on tape, instant, no re-recording. Kept takes get
// the same verbs as any take (play, export, cut to a deck) and go to the
// link like any other.
//
// One side at v1: the deck's 6-minute tape. When it fills the listener says
// so; "new side" wipes it and rolls again. Kept takes are marks on the side,
// so cut or share what you want before wiping. (Sides as separate tapes need
// the platform's tape switching, which is newer than the pin.)
//
// The strip is a scope of the last half minute: "now" at the right edge,
// history flowing left, kept regions shaded. Its peaks are read from the
// bus in this thread — nothing is asked of the engine.
import type { DeckController } from '@sk/audio/deck';
import { BLOCK_FRAMES, XPORT } from '@sk/audio/tape-fmt.gen';
import { deleteTakes, putTake, type TakeDoc } from '@sk/storage/db';
import type { TakeGroup } from '../cassette/takes';

export interface ListenerHost {
  resume(): void;
  error(msg: string): void;
  fmtTime(frames: number, sr: number): string;
  /** A kept take: hand it to the share pipeline. */
  onKeep(g: TakeGroup, name: string, deck: DeckController): void;
  shareLabel(g: TakeGroup): string;
  /** Cut a kept take to a deck as a dub plate. */
  cut(file: File, deck: 'a' | 'b'): void;
}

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
  private readonly keptEl: HTMLOListElement;
  private readonly emptyEl: HTMLElement;
  private readonly sideBtn: HTMLButtonElement;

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
    this.keptEl = q<HTMLOListElement>('.kept');
    this.emptyEl = q('.kept-empty');
    this.sideBtn = q<HTMLButtonElement>('.side');
    this.peaks = new Float32Array(STRIP_RATE * 6 * 60);
    this.peakPos = new Float64Array(this.peaks.length);
    for (const b of Array.from(root.querySelectorAll<HTMLButtonElement>('.keep'))) {
      b.addEventListener('click', () => void this.keep(Number(b.dataset['secs'])));
    }
    this.sideBtn.addEventListener('click', () => void this.newSide());
  }

  attach(deck: DeckController): void {
    this.deck = deck;
    deck.monitor(false);
    this.loadKept();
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
    if (!d || this.rolling || this.full) return;
    const s = d.status();
    if (s.recording) {
      this.rolling = true;
      return;
    }
    // Continue after whatever is already on the side — a reload mid-side.
    let start = 0;
    for (const c of d.tape.clips[0] ?? []) start = Math.max(start, c.stop);
    start = Math.ceil(start / BLOCK_FRAMES) * BLOCK_FRAMES;
    if (d.tape.lengthFrames - start < d.tape.sampleRate * 5) {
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
    const i = this.kept.findIndex((k) => k.id === doc.id);
    const g: TakeGroup = { track: 0, start, stop, layers: 1, tsMs: doc.tsMs, stock: doc.stock, ids: [doc.id] };
    this.host.onKeep(g, `keep ${String(i + 1)}`, d);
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
    this.keptEl.textContent = '';
    this.emptyEl.hidden = this.kept.length > 0;
    const sr = d.tape.sampleRate;
    this.kept.forEach((t, i) => {
      const g = this.groupOf(t);
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = `keep ${String(i + 1)}`;
      const meta = document.createElement('span');
      meta.className = 'meta';
      const share = this.host.shareLabel(g);
      meta.textContent = `${this.host.fmtTime(t.stop - t.start, sr)}${share ? ` · ${share}` : ''}`;
      const verbs = document.createElement('span');
      verbs.className = 'verbs';
      const mk = (label: string, fn: (b: HTMLButtonElement) => void): void => {
        const b = document.createElement('button');
        b.textContent = label;
        b.addEventListener('click', () => fn(b));
        verbs.appendChild(b);
      };
      mk(this.playing ? 'stop' : 'play', () => void this.play(t));
      mk('export', (b) => void this.exportKeep(t, i, b));
      mk('→ A', () => void this.toDeck(t, i, 'a'));
      mk('→ B', () => void this.toDeck(t, i, 'b'));
      mk('forget', () => void this.forget(t));
      li.append(name, meta, verbs);
      this.keptEl.appendChild(li);
    });
  }

  /** Render a kept region through the limiter — the listener never seeks. */
  private async fileOf(t: TakeDoc, i: number): Promise<File | null> {
    const d = this.deck;
    if (!d) return null;
    const r = await d.exportWav(t.start, t.stop);
    return new File([r.wav], `keep ${String(i + 1)}.wav`, { type: 'audio/wav' });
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

  private async exportKeep(t: TakeDoc, i: number, btn: HTMLButtonElement): Promise<void> {
    btn.disabled = true;
    try {
      const f = await this.fileOf(t, i);
      if (!f) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f);
      a.download = `prometheizz ${f.name}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
    } finally {
      btn.disabled = false;
    }
  }

  private async toDeck(t: TakeDoc, i: number, which: 'a' | 'b'): Promise<void> {
    const f = await this.fileOf(t, i);
    if (f) this.host.cut(f, which);
  }

  private async forget(t: TakeDoc): Promise<void> {
    const d = this.deck;
    if (!d) return;
    this.keptIds.delete(t.id);
    this.saveKept();
    await deleteTakes(d.db, [t.id]);
    await this.refresh();
  }

  /** Wipe the side and roll again. Kept takes are marks on this side: gone with it. */
  private async newSide(): Promise<void> {
    const d = this.deck;
    if (!d) return;
    if (this.kept.length > 0 && !confirm(`wipe this side? ${String(this.kept.length)} kept take(s) go with it — cut or share them first`)) return;
    d.recordStop();
    await new Promise((r) => setTimeout(r, 400));
    d.stop();
    await d.erase(0, 0, d.tape.lengthFrames);
    await deleteTakes(d.db, (await d.listTakes()).map((t) => t.id));
    this.keptIds.clear();
    this.saveKept();
    this.peakHead = 0;
    this.peaks.fill(0);
    this.full = false;
    this.rolling = false;
    await this.refresh();
    this.roll();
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
    this.sideBtn.hidden = !this.full;
    this.statusEl.textContent = s.dead
      ? 'the audio engine died — reload'
      : this.full
        ? 'side full — keep what you want, then start a new side'
        : s.recording
          ? `● listening · ${this.host.fmtTime(left, s.sampleRate)} left on this side`
          : 'touch anything to start listening';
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
