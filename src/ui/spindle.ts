// The spindle: the tickler's non-looping cousin. A finite tape wound on a
// spindle — it does not crawl and it does not wrap around. Two natures:
//
//   - a GAUGE: the tape is a ruler bound to a value. A fixed playhead sits
//     at the canvas centre; dragging the tape moves the value under it,
//     clamped at both ends. Double-tap sends it home to the centre.
//   - a LIST: segments laid down once; drag to see the far end, clamped.
//     Double-tap words with a place to go, and you go (as on the tickler).
//
// It wears the tickler's look — same type, same underline for a link — so
// the bar reads as one instrument.
import type { TickSeg } from './tickler';

const DIM = '#8a7a96';
const TICK = '#4a4152';
const HEAD = '#e8dcef';

export interface GaugeSpec {
  /** The bound value, 0..1. Read every frame; the spindle never drifts. */
  get: () => number;
  set: (v: number) => void;
  /** Where double-tap sends it. Default 0.5 — the centre. */
  home?: number;
  /** Labels for the two ends of the tape. */
  ends: [string, string];
  endColors?: [string, string];
  /** What the centre of the ruler says. Default '0'. */
  centerLabel?: string;
}

export class Spindle {
  private listFn: (() => TickSeg[]) | null = null;
  private off = 0;
  private vel = 0;
  private maxOff = 0;
  private grab: { x: number; lastMs: number } | null = null;
  private down: { x: number; ms: number } | null = null;
  private lastTap: { x: number; ms: number } | null = null;
  private lastMs = 0;
  /** Where each link sat on the last frame, CSS px (for taps and tests). */
  hits: { x0: number; x1: number; go: () => void }[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly gauge: GaugeSpec | null = null,
  ) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      this.grab = { x: e.clientX, lastMs: performance.now() };
      this.down = { x: e.clientX, ms: performance.now() };
      this.vel = 0;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic */
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.grab) return;
      const now = performance.now();
      const dt = Math.max(1, now - this.grab.lastMs) / 1000;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const dx = (e.clientX - this.grab.x) * dpr;
      this.push(-dx);
      this.vel = -dx / dt;
      this.grab = { x: e.clientX, lastMs: now };
    });
    canvas.addEventListener('pointerup', (e) => {
      this.grab = null;
      const d = this.down;
      this.down = null;
      const now = performance.now();
      if (d && Math.abs(e.clientX - d.x) < 6 && now - d.ms < 300) {
        if (this.lastTap && now - this.lastTap.ms < 350 && Math.abs(e.clientX - this.lastTap.x) < 40) {
          this.lastTap = null;
          if (this.gauge) {
            this.vel = 0;
            this.gauge.set(this.gauge.home ?? 0.5);
            return;
          }
          const r = canvas.getBoundingClientRect();
          const x = e.clientX - r.left;
          this.hits.find((hh) => x >= hh.x0 && x <= hh.x1)?.go();
          return;
        }
        this.lastTap = { x: e.clientX, ms: now };
      }
    });
    canvas.addEventListener('pointercancel', () => {
      this.grab = null;
      this.down = null;
    });
  }

  /** Plug the list source in (list nature only). */
  list(fn: () => TickSeg[]): void {
    this.listFn = fn;
  }

  /** Move the tape by `d` device px, clamped to the ends. */
  private push(d: number): void {
    if (this.gauge) {
      const t = this.travel();
      if (t > 0) this.gauge.set(Math.min(1, Math.max(0, this.gauge.get() + d / t)));
      return;
    }
    this.off = Math.min(this.maxOff, Math.max(0, this.off + d));
  }

  /** The ruler's length in device px — one full A-to-B throw. */
  private travel(): number {
    return this.canvas.width;
  }

  frame(nowMs: number): void {
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = c.getContext('2d');
    if (!g) return;
    const dtRaw = this.lastMs === 0 ? 1 / 60 : (nowMs - this.lastMs) / 1000;
    const dt = Number.isFinite(dtRaw) ? Math.min(0.25, Math.max(0, dtRaw)) : 1 / 60;
    this.lastMs = nowMs;
    if (!this.grab && Math.abs(this.vel) > 1) {
      // A fling coasts and dies — there is no crawl to return to.
      this.vel *= Math.exp(-dt / 0.25);
      this.push(this.vel * dt);
    }
    g.clearRect(0, 0, w, h);
    g.font = `${String(Math.round(Math.min(h * 0.62, 30 * dpr)))}px ui-monospace, Menlo, monospace`;
    g.textBaseline = 'middle';
    const y = h / 2;
    if (this.gauge) {
      this.drawGauge(g, w, h, y);
      return;
    }
    if (!this.listFn) return;
    let segs: TickSeg[] = [];
    try {
      segs = this.listFn();
    } catch {
      segs = [];
    }
    const widths = segs.map((sg) => g.measureText(sg.text).width);
    const total = widths.reduce((a, b) => a + b, 0);
    this.maxOff = Math.max(0, total - w * 0.85);
    this.off = Math.min(this.maxOff, this.off);
    this.hits = [];
    let x = -this.off;
    for (let i = 0; i < segs.length; i += 1) {
      const sg = segs[i];
      const sw = widths[i] ?? 0;
      if (sg && x + sw > 0 && x < w) {
        g.fillStyle = sg.color ?? DIM;
        g.fillText(sg.text, x, y);
        if (sg.go) {
          g.fillRect(x, h - Math.max(1, h * 0.08), sw, Math.max(1, h * 0.08));
          this.hits.push({ x0: x / dpr, x1: (x + sw) / dpr, go: sg.go });
        }
      }
      x += sw;
    }
  }

  private drawGauge(g: CanvasRenderingContext2D, w: number, h: number, y: number): void {
    const sp = this.gauge;
    if (!sp) return;
    const t = this.travel();
    const v = Math.min(1, Math.max(0, sp.get()));
    // The scale point under the playhead is v*t; the tape shifts to put it
    // at the canvas centre.
    const base = w / 2 - v * t;
    const at = (frac: number): number => base + frac * t;
    // Ticks every eighth; taller at the quarters.
    for (let i = 0; i <= 8; i += 1) {
      const x = at(i / 8);
      if (x < -4 || x > w + 4) continue;
      const tall = i % 2 === 0;
      g.fillStyle = TICK;
      g.fillRect(x, tall ? h * 0.2 : h * 0.35, Math.max(1, h * 0.06), tall ? h * 0.6 : h * 0.3);
    }
    const [la, lb] = sp.ends;
    const [ca, cb] = sp.endColors ?? [DIM, DIM];
    g.fillStyle = ca;
    g.fillText(` ${la}`, at(0) + h * 0.15, y);
    g.fillStyle = cb;
    const bw = g.measureText(`${lb} `).width;
    g.fillText(`${lb} `, at(1) - bw - h * 0.15, y);
    const mid = sp.centerLabel ?? '0';
    const mw = g.measureText(mid).width;
    g.fillStyle = DIM;
    g.fillText(mid, at(0.5) - mw / 2 - h * 0.7, y);
    // The playhead: fixed, bright, the one thing that never moves.
    g.fillStyle = HEAD;
    g.fillRect(w / 2 - Math.max(1, h * 0.05), 0, Math.max(2, h * 0.1), h);
  }
}
