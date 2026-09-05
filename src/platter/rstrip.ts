// The record as a strip: the deck's other view. The record's waveform laid
// out left to right, the head on it, the beat grid behind, the kept loops'
// in and out as brackets in their tints — the cassette's strip, for one
// record. Fit shows the whole record still, the head moving over it; zoomed
// in, the head sits at centre and the record flows under it. A hand on the
// strip is a hand on the record — the platter's physics, by way of the
// deck's callbacks — a double tap puts the head, and the lit loop's brackets
// drag. It draws; it decides nothing about the sound.
import type { Wave } from './waveform';

export interface StripMark {
  /** Tape frame. */
  at: number;
  kind: 'in' | 'out';
  /** 0…3 a kept loop, -1 a point being set. */
  slot: number;
  on: boolean;
}

export interface StripView {
  pos: number;
  sr: number;
  clip: { start: number; stop: number };
  /** The loop that is on (lit slot or custom), tape frames — its brackets drag. */
  lit: { in: number; out: number } | null;
  marks: StripMark[];
  /** Tape frames per beat, from the clip's start; 0 for no grid. */
  beatF: number;
}

export interface RecordStripEvents {
  onGrab(): void;
  /** The hand's speed as a rate against 1×. */
  onScrub(rate: number): void;
  onRelease(): void;
  onSeek(frame: number): void;
  /** The lit loop's bracket moved. */
  onLoop(inF: number, outF: number): void;
}

const SLOT_TINTS = ['#ffb347', '#5bd1ff', '#8dff7a', '#ff7ad9'];
const GRAB_TAU = 0.045;
/** The hand is geared up, like the cassette's strip. */
const SCRUB_GAIN = 3;
const STILL_S = 0.06;
const DOUBLE_MS = 300;

export class RecordStrip {
  private readonly cx: CanvasRenderingContext2D;
  private wave: Wave | null = null;
  /** Window across the strip, seconds; null fits the record. */
  zoomSecs: number | null = null;
  private view: StripView | null = null;
  private drag: 'in' | 'out' | 'tape' | null = null;
  private lastX = 0;
  private lastMoveMs = 0;
  private lastDownMs = 0;
  private scrubRate = 0;
  private scrubSent = NaN;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ev: RecordStripEvents,
  ) {
    const cx = canvas.getContext('2d');
    if (!cx) throw new Error('no 2d context');
    this.cx = cx;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomBy(e.deltaY < 0 ? 0.5 : 2);
      },
      { passive: false },
    );
  }

  setWave(w: Wave | null): void {
    this.wave = w;
  }

  /** Zoom in (factor < 1) or out; out past the record fits it. */
  zoomBy(factor: number): void {
    const v = this.view;
    if (!v) return;
    const fit = (v.clip.stop - v.clip.start) / v.sr;
    const cur = this.zoomSecs ?? fit;
    const next = Math.max(0.25, cur * factor);
    this.zoomSecs = next >= fit ? null : next;
  }

  /** Is the whole record on the strip? */
  private get fitted(): boolean {
    return this.zoomSecs === null;
  }

  /** The window's first frame and its span, for the current view. */
  private window(): { first: number; span: number } {
    const v = this.view;
    if (!v) return { first: 0, span: 1 };
    if (this.fitted) return { first: v.clip.start, span: Math.max(1, v.clip.stop - v.clip.start) };
    const span = this.zoomSecs! * v.sr;
    return { first: v.pos - span / 2, span };
  }

  private xOf(frame: number, w: number): number {
    const { first, span } = this.window();
    return ((frame - first) / span) * w;
  }

  private frameAt(clientX: number): number {
    const r = this.canvas.getBoundingClientRect();
    const { first, span } = this.window();
    return Math.round(first + ((clientX - r.left) / Math.max(1, r.width)) * span);
  }

  /** The record frame under a screen x, inside the record; null with no record. */
  frameAtClient(clientX: number): number | null {
    const v = this.view;
    if (!v) return null;
    return Math.max(v.clip.start, Math.min(v.clip.stop, this.frameAt(clientX)));
  }

  private down(e: PointerEvent): void {
    const v = this.view;
    if (!v) return;
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const now = performance.now();
    const grab = 14;
    if (v.lit && Math.abs(x - this.xOf(v.lit.in, r.width)) < grab) this.drag = 'in';
    else if (v.lit && Math.abs(x - this.xOf(v.lit.out, r.width)) < grab) this.drag = 'out';
    else if (now - this.lastDownMs < DOUBLE_MS) {
      this.lastDownMs = 0;
      this.ev.onSeek(Math.max(v.clip.start, Math.min(v.clip.stop, this.frameAt(e.clientX))));
      return;
    } else {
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
      /* synthetic */
    }
  }

  private move(e: PointerEvent): void {
    const v = this.view;
    if (!this.drag || !v) return;
    const r = this.canvas.getBoundingClientRect();
    if (this.drag === 'tape') {
      const now = performance.now();
      const dt = Math.max(1, now - this.lastMoveMs) / 1000;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.lastMoveMs = now;
      const { span } = this.window();
      const framesPerPx = span / Math.max(1, r.width);
      // Fitted, the hand moves the head over a still record: right is
      // forward. Zoomed, the record flows under a fixed head: left is forward.
      const sign = this.fitted ? 1 : -1;
      const raw = ((sign * dx) / dt) * framesPerPx * SCRUB_GAIN / v.sr;
      const k = 1 - Math.exp(-dt / GRAB_TAU);
      this.scrubRate += k * (raw - this.scrubRate);
      this.sendScrub();
      return;
    }
    if (!v.lit) return;
    const f = Math.max(v.clip.start, Math.min(v.clip.stop, this.frameAt(e.clientX)));
    const minLen = Math.round(v.sr * 0.05);
    if (this.drag === 'in') this.ev.onLoop(Math.min(f, v.lit.out - minLen), v.lit.out);
    else this.ev.onLoop(v.lit.in, Math.max(f, v.lit.in + minLen));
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
    // The hand's reach, like the disc's: ±4; the tape rides its own ceiling.
    const v = Math.max(-4, Math.min(4, this.scrubRate));
    if (Math.abs(v - this.scrubSent) < 1e-3) return;
    this.scrubSent = v;
    this.ev.onScrub(v);
  }

  frame(view: StripView | null, nowMs: number): void {
    this.view = view;
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    if (this.drag === 'tape' && (nowMs - this.lastMoveMs) / 1000 > STILL_S) {
      this.scrubRate *= Math.exp(-(1 / 60) / GRAB_TAU);
      if (Math.abs(this.scrubRate) < 0.01) this.scrubRate = 0;
      this.sendScrub();
    }
    const g = this.cx;
    g.clearRect(0, 0, w, h);
    if (!view) return;
    const { first, span } = this.window();
    const len = Math.max(1, view.clip.stop - view.clip.start);
    // The lit loop: a band.
    if (view.lit) {
      const xi = this.xOf(view.lit.in, w);
      const xo = this.xOf(view.lit.out, w);
      g.fillStyle = 'rgba(160, 90, 214, 0.16)';
      g.fillRect(Math.max(0, xi), 0, Math.min(w, xo) - Math.max(0, xi), h);
    }
    // The grid, bounded like the cassette's.
    if (view.beatF > 0) {
      const pxPerBeat = (view.beatF / span) * w;
      if (pxPerBeat >= 4) {
        const k0 = Math.max(0, Math.floor((first - view.clip.start) / view.beatF));
        const k1 = Math.ceil((first + span - view.clip.start) / view.beatF);
        for (let k = k0; k <= k1; k += 1) {
          const f = view.clip.start + k * view.beatF;
          if (f > view.clip.stop) break;
          const x = Math.round(this.xOf(f, w));
          if (x < 0 || x > w) continue;
          g.fillStyle = k % 4 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)';
          g.fillRect(x, 0, 1, h);
        }
      }
    }
    // The waveform: bins over the clip, drawn for the window.
    const wave = this.wave;
    if (wave && wave.min.length > 1) {
      const bins = wave.min.length;
      const framesPerBin = len / bins;
      const b0 = Math.max(0, Math.floor((first - view.clip.start) / framesPerBin));
      const b1 = Math.min(bins - 1, Math.ceil((first + span - view.clip.start) / framesPerBin));
      const pxPerBin = (framesPerBin / span) * w;
      const mid = h / 2;
      const amp = h * 0.44;
      g.fillStyle = 'rgba(200, 150, 240, 0.8)';
      if (pxPerBin >= 1) {
        for (let b = b0; b <= b1; b += 1) {
          const lo = wave.min[b] ?? 0;
          const hi = wave.max[b] ?? 0;
          if (lo === 0 && hi === 0) continue;
          const x = this.xOf(view.clip.start + b * framesPerBin, w);
          const top = mid - hi * amp;
          g.fillRect(x, top, Math.max(1, pxPerBin), Math.max(1, (mid - lo * amp) - top));
        }
      } else {
        // More bins than pixels: one column per pixel, the bins' extremes.
        const binsPerPx = 1 / pxPerBin;
        for (let x = 0; x < w; x += 1) {
          const ba = Math.floor(b0 + x * binsPerPx);
          const bb = Math.min(b1, Math.floor(b0 + (x + 1) * binsPerPx));
          if (ba > b1) break;
          let lo = 0;
          let hi = 0;
          for (let b = ba; b <= bb; b += 1) {
            lo = Math.min(lo, wave.min[b] ?? 0);
            hi = Math.max(hi, wave.max[b] ?? 0);
          }
          if (lo === 0 && hi === 0) continue;
          const top = mid - hi * amp;
          g.fillRect(x, top, 1, Math.max(1, (mid - lo * amp) - top));
        }
      }
    }
    // Marks: brackets in their tints; the lit loop's are bright.
    for (const mk of view.marks) {
      const x = this.xOf(mk.at, w);
      if (x < -6 || x > w + 6) continue;
      const tint = mk.slot >= 0 ? (SLOT_TINTS[mk.slot % SLOT_TINTS.length] ?? '#fff') : '#ffffff';
      g.globalAlpha = mk.on ? 1 : 0.55;
      g.fillStyle = tint;
      g.fillRect(Math.round(x) - 1, 0, 2, h);
      const tab = Math.max(6, h * 0.08);
      if (mk.kind === 'in') g.fillRect(Math.round(x), 0, tab, 3);
      else g.fillRect(Math.round(x) - tab, 0, tab, 3);
      g.globalAlpha = 1;
    }
    // The head.
    const hx = this.fitted ? this.xOf(view.pos, w) : w / 2;
    g.fillStyle = '#ffffff';
    g.fillRect(Math.round(hx) - 1, 0, 2, h);
  }
}
