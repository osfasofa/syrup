// The tickler: a looping ticker tape as a component. Sources plug in as
// FEEDS — each a function producing coloured text, each owning a slice of
// the tape (its width, in characters; text longer is clipped, shorter is
// padded, so the tape's length holds steady while the words swap in and
// out). The tape rolls at a constant crawl, loops seamlessly, and a finger
// can grab it: drag, fling, let go, and it eases back to the crawl.
export interface TickSeg {
  text: string;
  color?: string;
  /** A place this text goes: double-tap the words to travel. Underlined. */
  go?: () => void;
}

export type TickFeed = () => TickSeg[];

const DIM = '#8a7a96';
const SEP = '  ···  ';
const SEP_COLOR = '#4a4152';

export class Tickler {
  private readonly feeds = new Map<string, { fn: TickFeed; width: number | null }>();
  private pos = 0;
  private vel: number;
  private grab: { x: number; lastMs: number } | null = null;
  private lastMs = 0;
  /** Where each link sat on the last frame, CSS px. */
  private hits: { x0: number; x1: number; go: () => void }[] = [];
  private down: { x: number; ms: number } | null = null;
  private lastTap: { x: number; ms: number } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** The crawl, px/s at 1x scale. */
    private readonly base = 24,
  ) {
    this.vel = base;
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
      this.pos -= dx;
      this.vel = -dx / dt;
      this.grab = { x: e.clientX, lastMs: now };
    });
    canvas.addEventListener('pointerup', (e) => {
      this.grab = null;
      const d = this.down;
      this.down = null;
      const now = performance.now();
      // A tap: barely moved, quickly up. Two of them near each other is a
      // double-tap — and if words with a place under it, we go there.
      if (d && Math.abs(e.clientX - d.x) < 6 && now - d.ms < 300) {
        if (this.lastTap && now - this.lastTap.ms < 350 && Math.abs(e.clientX - this.lastTap.x) < 40) {
          this.lastTap = null;
          const r = canvas.getBoundingClientRect();
          const x = e.clientX - r.left;
          const hit = this.hits.find((hh) => x >= hh.x0 && x <= hh.x1);
          hit?.go();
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

  /** Plug a source in. `width` is its slice of tape, in characters — null
   *  lets it take its natural length (a tape that breathes). */
  feed(id: string, fn: TickFeed, width: number | null = null): void {
    this.feeds.set(id, { fn, width });
  }

  remove(id: string): void {
    this.feeds.delete(id);
  }

  /** Clip or pad a feed's output to its slice. */
  private fit(segs: TickSeg[], width: number | null): TickSeg[] {
    if (width === null) return segs;
    const out: TickSeg[] = [];
    let used = 0;
    for (const sg of segs) {
      if (used >= width) break;
      const room = width - used;
      const text = sg.text.length > room ? `${sg.text.slice(0, Math.max(0, room - 1))}…` : sg.text;
      out.push({ text, color: sg.color, go: sg.go });
      used += text.length;
    }
    if (used < width) out.push({ text: ' '.repeat(width - used) });
    return out;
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
    if (!this.grab) {
      this.vel += (this.base * dpr - this.vel) * (1 - Math.exp(-dt / 0.6));
      this.pos += this.vel * dt;
    }
    g.clearRect(0, 0, w, h);
    g.font = `${String(Math.round(h * 0.62))}px ui-monospace, Menlo, monospace`;
    g.textBaseline = 'middle';
    const segs: TickSeg[] = [];
    for (const { fn, width } of this.feeds.values()) {
      let got: TickSeg[] = [];
      try {
        got = fn();
      } catch {
        got = [];
      }
      if (got.length === 0 && width === null) continue;
      segs.push(...this.fit(got, width));
      segs.push({ text: SEP, color: SEP_COLOR });
    }
    if (segs.length === 0) return;
    const widths = segs.map((sg) => g.measureText(sg.text).width);
    const total = widths.reduce((a, b) => a + b, 0);
    if (total <= 0) return;
    let start = -(((this.pos % total) + total) % total);
    const y = h / 2;
    this.hits = [];
    while (start < w) {
      let x = start;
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
      start += total;
    }
  }
}
