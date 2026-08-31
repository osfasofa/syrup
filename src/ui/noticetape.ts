// The notice tape: the console's voice. Unlike the tickler, a message here
// is STAMPED onto the tape as it enters from the right and loops only while
// it is the current one. When a new message arrives, every run of the old
// one fast-forwards off the left edge and never comes back; the new message
// starts its own loop. Double-tap opens the history underneath.
interface Run {
  text: string;
  color: string;
  x: number;
  w: number;
  fast: boolean;
}

const GAP_F = 0.35;

export class NoticeTape {
  private runs: Run[] = [];
  private current: { text: string; color: string } | null = null;
  private lastMs = 0;
  private lastTap: { x: number; ms: number } | null = null;
  /** Double-tap: show the tape's history. */
  onExpand: (() => void) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** Crawl, px/s at 1x scale; old runs leave at 4x. */
    private readonly speed = 46,
  ) {
    canvas.style.touchAction = 'manipulation';
    canvas.addEventListener('pointerup', (e) => {
      const now = performance.now();
      if (this.lastTap && now - this.lastTap.ms < 350 && Math.abs(e.clientX - this.lastTap.x) < 40) {
        this.lastTap = null;
        this.onExpand?.();
        return;
      }
      this.lastTap = { x: e.clientX, ms: now };
    });
  }

  /** The new word: old runs fast-forward off and are not seen again. */
  say(text: string, color = '#e0a53d'): void {
    if (this.current?.text === text) return;
    this.current = { text, color };
    for (const r of this.runs) r.fast = true;
  }

  get text(): string {
    return this.current?.text ?? '';
  }

  /** Quiet: the current word stops respawning and crawls off. */
  clear(): void {
    this.current = null;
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
    g.clearRect(0, 0, w, h);
    g.font = `${String(Math.round(Math.min(h * 0.62, 30 * dpr)))}px ui-monospace, Menlo, monospace`;
    g.textBaseline = 'middle';
    const v = this.speed * dpr;
    for (const r of this.runs) r.x -= v * (r.fast ? 4 : 1) * dt;
    this.runs = this.runs.filter((r) => r.x + r.w > 0);
    const cur = this.current;
    // The new word waits at the wings until every old run has left — two
    // messages never share the tape.
    if (cur && !this.runs.some((r) => r.fast)) {
      const live = this.runs.filter((r) => !r.fast && r.text === cur.text);
      const lastRight = live.length > 0 ? Math.max(...live.map((r) => r.x + r.w)) : -Infinity;
      if (lastRight < w - w * GAP_F) {
        this.runs.push({ text: cur.text, color: cur.color, x: w, w: g.measureText(cur.text).width, fast: false });
      }
    }
    const y = h / 2;
    for (const r of this.runs) {
      if (r.x > w || r.x + r.w < 0) continue;
      g.fillStyle = r.color;
      g.fillText(r.text, r.x, y);
    }
  }
}
