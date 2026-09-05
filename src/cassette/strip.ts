// The cassette's strip: the tape's waveform flowing under a fixed playhead,
// four lanes, with the loop's in and out as brackets you drag, and the tape
// itself scrubbed by hand like the record (a double tap puts the head). The peaks
// come from the platform's on-disk pyramid (deck.peaks, pinned 7c5eea4):
// one request per lane per refresh, cached on a window twice the strip's
// width and keyed on the deck's generation, refreshed when the head leaves
// the cached middle, when anything edits the tape, and on a clock while a
// record is running.
import type { DeckController } from '@sk/audio/deck';
import { beatFrame, beatFrames, snapFrame, type Tempo } from '../tempo/tempo';

/** Seconds of tape across the strip at 1×. */
const WINDOW_SECS = 16;
/** Seconds between refreshes while recording (the tail grows under the head). */
const RECORD_REFRESH_MS = 400;
const TRACKS = 4;

export interface StripEvents {
  /** The user dragged a bracket: a new loop in/out (frames). */
  onLoop(inF: number, outF: number): void;
  /** The user double-tapped the strip: seek there (frames). */
  onSeek(frame: number): void;
  /** A hand took the tape: scrubbing begins. */
  onGrab(): void;
  /** The hand's speed as a tape rate (1 = the tape flowing at 1×), while scrubbing. */
  onScrub(rate: number): void;
  /** The hand let go. */
  onRelease(): void;
}

/** The hand is geared up: a short drag winds hard. The deck still caps the
 *  rate at 2x, so the gain buys reach, not speed (owner: dragging felt slow). */
const SCRUB_GAIN = 3;
/** Velocity smoothing while the tape is held, seconds. */
const GRAB_TAU = 0.045;
/** A finger that has not moved for this long holds the tape still. */
const STILL_S = 0.06;
/** Two taps within this many ms is a seek. */
const DOUBLE_MS = 300;

interface Cache {
  start: number; // first frame of the cached window
  frames: number; // frames the cache covers
  cols: number; // columns (min/max pairs) per lane
  gen: number;
  lanes: (Float32Array | null)[];
}

export class Strip {
  private readonly cx: CanvasRenderingContext2D;
  private cache: Cache | null = null;
  private fetching = false;
  private lastFetch = 0;
  private drag: 'in' | 'out' | 'tape' | null = null;
  private lastX = 0;
  private lastMoveMs = 0;
  private lastDownMs = 0;
  private scrubRate = 0;
  private scrubSent = NaN;
  private pos = 0;
  private loop = { in: 0, out: 0, on: false };
  private sr = 48000;
  private length = 0;
  private recording = false;
  /** The grid to draw, and to snap to when `snap` is on. */
  private tempo: Tempo | null = null;
  snap = true;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ev: StripEvents,
  ) {
    const cx = canvas.getContext('2d');
    if (!cx) throw new Error('no 2d context');
    this.cx = cx;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
  }

  setTempo(t: Tempo | null): void {
    this.tempo = t;
  }

  /** A hand-set point, on the beat when snapping. */
  private snapped(frame: number): number {
    if (!this.snap || !this.tempo) return frame;
    return snapFrame(this.tempo, frame, this.sr);
  }

  /** Frames across the strip. */
  private get windowFrames(): number {
    return WINDOW_SECS * this.sr;
  }

  private frameAt(clientX: number): number {
    const r = this.canvas.getBoundingClientRect();
    const t = (clientX - r.left) / Math.max(1, r.width);
    return Math.round(this.pos + (t - 0.5) * this.windowFrames);
  }

  /** The tape frame under a screen x, on the tape. */
  frameAtClient(clientX: number): number {
    return Math.max(0, Math.min(this.length, this.frameAt(clientX)));
  }

  private xOf(frame: number, w: number): number {
    return (0.5 + (frame - this.pos) / this.windowFrames) * w;
  }

  private down(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    const w = r.width;
    const x = e.clientX - r.left;
    const grab = 14; // css px
    const xin = this.xOf(this.loop.in, w);
    const xout = this.xOf(this.loop.out, w);
    const now = performance.now();
    if (Math.abs(x - xin) < grab) this.drag = 'in';
    else if (Math.abs(x - xout) < grab) this.drag = 'out';
    else if (now - this.lastDownMs < DOUBLE_MS) {
      // A double tap: put the head there.
      this.lastDownMs = 0;
      this.ev.onSeek(Math.max(0, Math.min(this.length, this.snapped(this.frameAt(e.clientX)))));
      return;
    } else {
      // A hand on the tape: it follows the finger, like the record.
      this.drag = 'tape';
      this.lastDownMs = now;
      this.lastX = e.clientX;
      this.lastMoveMs = now;
      this.scrubRate = 0;
      this.scrubSent = NaN;
      this.ev.onGrab();
      this.sendScrub();
    }
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer */
    }
  }

  private move(e: PointerEvent): void {
    if (!this.drag) return;
    if (this.drag === 'tape') {
      const now = performance.now();
      const dt = Math.max(1, now - this.lastMoveMs) / 1000;
      const r = this.canvas.getBoundingClientRect();
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.lastMoveMs = now;
      // The tape flows right-to-left under the head, so a drag to the left is
      // the tape going forward. px/s → frames/s → a rate against 1×.
      const framesPerPx = this.windowFrames / Math.max(1, r.width);
      const raw = ((-dx / dt) * framesPerPx * SCRUB_GAIN) / this.sr;
      const k = 1 - Math.exp(-dt / GRAB_TAU);
      this.scrubRate += k * (raw - this.scrubRate);
      this.sendScrub();
      return;
    }
    const f = Math.max(0, Math.min(this.length, this.snapped(this.frameAt(e.clientX))));
    const minLen = Math.round(this.sr * 0.05);
    if (this.drag === 'in') this.ev.onLoop(Math.min(f, this.loop.out - minLen), this.loop.out);
    else this.ev.onLoop(this.loop.in, Math.max(f, this.loop.in + minLen));
  }

  private up(e: PointerEvent): void {
    if (!this.drag) return;
    const was = this.drag;
    this.drag = null;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* fine */
    }
    if (was === 'tape') this.ev.onRelease();
  }

  private sendScrub(): void {
    const v = Math.max(-2, Math.min(2, this.scrubRate));
    if (Math.abs(v - this.scrubSent) < 1e-3) return;
    this.scrubSent = v;
    this.ev.onScrub(v);
  }

  /** Once per frame with the deck's status; fetches when the cache is stale. */
  frame(deck: DeckController, nowMs: number): void {
    const s = deck.status();
    this.pos = s.pos;
    this.sr = s.sampleRate;
    this.length = s.lengthFrames;
    this.loop = { in: s.loopIn, out: s.loopOut, on: s.loopOn };
    this.recording = s.recording;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.cache = null;
    }
    if (this.drag === 'tape' && (nowMs - this.lastMoveMs) / 1000 > STILL_S) {
      // A finger that stops moving holds the tape without waiting for a pointermove.
      this.scrubRate *= Math.exp(-(1 / 60) / GRAB_TAU);
      if (Math.abs(this.scrubRate) < 0.01) this.scrubRate = 0;
      this.sendScrub();
    }
    const win = this.windowFrames;
    const c = this.cache;
    const stale =
      !c ||
      c.gen !== s.generation ||
      this.pos < c.start + win * 0.25 ||
      this.pos > c.start + c.frames - win * 0.25 ||
      (this.recording && nowMs - this.lastFetch > RECORD_REFRESH_MS);
    if (stale && !this.fetching) void this.fetch(deck, s.generation, w, nowMs);
    this.draw(w, h);
  }

  private async fetch(deck: DeckController, gen: number, w: number, nowMs: number): Promise<void> {
    this.fetching = true;
    this.lastFetch = nowMs;
    try {
      const win = this.windowFrames;
      const start = Math.max(0, Math.floor(this.pos - win));
      const end = Math.min(this.length, Math.ceil(this.pos + win));
      const frames = Math.max(1, end - start);
      const cols = Math.max(2, Math.round((w * frames) / win)); // one column per strip pixel
      const lanes = await Promise.all(
        Array.from({ length: TRACKS }, (_, tr) => deck.peaks(tr, start, end, cols).catch(() => null)),
      );
      this.cache = { start, frames, cols, gen, lanes };
    } finally {
      this.fetching = false;
    }
  }

  private draw(w: number, h: number): void {
    const g = this.cx;
    g.clearRect(0, 0, w, h);
    const win = this.windowFrames;
    const laneH = h / TRACKS;
    // The loop: a band, brighter when engaged.
    const xin = this.xOf(this.loop.in, w);
    const xout = this.xOf(this.loop.out, w);
    if (this.loop.out > this.loop.in) {
      g.fillStyle = this.loop.on ? 'rgba(160, 90, 214, 0.16)' : 'rgba(160, 90, 214, 0.06)';
      g.fillRect(Math.max(0, xin), 0, Math.min(w, xout) - Math.max(0, xin), h);
    }
    // The grid: beats faint, bars brighter with their number. Bounded: when
    // beats are closer than a few pixels only bars draw, and when bars are,
    // nothing does.
    const t = this.tempo;
    if (t) {
      const bf = beatFrames(t, this.sr);
      const pxPerBeat = (bf / win) * w;
      const perBar = t.meter.beats;
      const beatsVisible = pxPerBeat >= 4;
      const barsVisible = pxPerBeat * perBar >= 4;
      if (barsVisible) {
        const k0 = Math.floor((this.pos - win / 2 - t.origin) / bf) - 1;
        const k1 = Math.ceil((this.pos + win / 2 - t.origin) / bf) + 1;
        g.font = `${String(Math.round(laneH * 0.42))}px ui-monospace, monospace`;
        g.textAlign = 'left';
        g.textBaseline = 'top';
        for (let k = k0; k <= k1; k += 1) {
          const isBar = ((k % perBar) + perBar) % perBar === 0;
          if (!isBar && !beatsVisible) continue;
          const f = beatFrame(t, k, this.sr);
          if (f < 0) continue;
          const x = this.xOf(f, w);
          if (x < -1 || x > w + 1) continue;
          g.fillStyle = isBar ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)';
          g.fillRect(Math.round(x), 0, 1, h);
          if (isBar && pxPerBeat * perBar >= 24) {
            g.fillStyle = 'rgba(255,255,255,0.3)';
            g.fillText(String(k / perBar + 1), Math.round(x) + 3, 2);
          }
        }
      }
    }
    // The lanes.
    const c = this.cache;
    for (let tr = 0; tr < TRACKS; tr += 1) {
      const y0 = tr * laneH;
      g.fillStyle = 'rgba(255,255,255,0.04)';
      g.fillRect(0, y0 + laneH - 1, w, 1);
      const lane = c?.lanes[tr];
      if (!c || !lane) continue;
      const framesPerCol = c.frames / c.cols;
      const x0 = this.xOf(c.start, w);
      const pxPerCol = (framesPerCol / win) * w;
      g.fillStyle = 'rgba(200, 150, 240, 0.8)';
      const mid = y0 + laneH / 2;
      const amp = laneH * 0.46;
      for (let k = 0; k < c.cols; k += 1) {
        const x = x0 + k * pxPerCol;
        if (x < -2 || x > w + 2) continue;
        const lo = lane[2 * k] ?? 0;
        const hi = lane[2 * k + 1] ?? 0;
        if (lo === 0 && hi === 0) continue; // silence draws empty
        const top = mid - hi * amp;
        const bot = mid - lo * amp;
        g.fillRect(x, top, Math.max(1, pxPerCol), Math.max(1, bot - top));
      }
    }
    // Brackets.
    g.fillStyle = this.loop.on ? '#e8dcef' : '#8a7a96';
    for (const x of [xin, xout]) {
      if (x < -6 || x > w + 6) continue;
      g.fillRect(x - 1, 0, 2, h);
      g.fillRect(x - 5, 0, 10, 3);
      g.fillRect(x - 5, h - 3, 10, 3);
    }
    // The head, fixed at centre.
    g.fillStyle = this.recording ? '#e5533d' : '#ffffff';
    g.fillRect(w / 2 - 1, 0, 2, h);
  }
}
