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
}

const GAP_F = 0.35;
/** The fast-forward: what the tape accelerates toward while the new word
 *  is still riding in. */
const FF = 6;

export class NoticeTape {
  private runs: Run[] = [];
  private current: { text: string; color: string } | null = null;
  private boost = 1;
  private pendingSplice = false;
  /** The run still riding in: the boost holds until it reaches mid-tape. */
  private arriving: Run | null = null;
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

  /** The new word SPLICES in at the standard gap behind whatever rides
   *  the tape; the whole tape fast-forwards — the old word rushes off,
   *  the new rushes in at the same speed — then slows to the crawl. */
  say(text: string, color = '#e0a53d'): void {
    if (this.current?.text === text) return;
    this.current = { text, color };
    this.pendingSplice = true;
  }

  get text(): string {
    return this.current?.text ?? '';
  }

  /** Quiet: the current word stops respawning and crawls off. */
  clear(): void {
    this.current = null;
    this.arriving = null;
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
    // One tape, one velocity. While a word is riding in, the tape
    // ACCELERATES all the way and aims it at mid-tape, braking just in
    // time; from there the physics ease it back down to the crawl.
    if (this.arriving && !this.runs.includes(this.arriving)) this.arriving = null;
    if (this.arriving) {
      const dist = this.arriving.x - w * 0.5;
      const braking = this.speed * dpr * this.boost * 0.35;
      if (dist > braking) {
        this.boost += (FF - this.boost) * (1 - Math.exp(-dt / 0.2));
      } else {
        this.arriving = null;
      }
    }
    if (!this.arriving) {
      this.boost += (1 - this.boost) * (1 - Math.exp(-dt / 0.45));
      if (this.boost < 1.02) this.boost = 1;
    }
    const v = this.speed * dpr * this.boost;
    for (const r of this.runs) r.x -= v * dt;
    this.runs = this.runs.filter((r) => r.x + r.w > 0);
    const cur = this.current;
    if (cur && this.pendingSplice) {
      // Right behind the last thing on tape, at the standard gap — even if
      // that is beyond the wing: it rides in on the fast-forward.
      this.pendingSplice = false;
      const rEdge = this.runs.length > 0 ? Math.max(...this.runs.map((r) => r.x + r.w)) : -Infinity;
      const x = Math.max(w, rEdge + w * GAP_F);
      const run: Run = { text: cur.text, color: cur.color, x, w: g.measureText(cur.text).width };
      this.runs.push(run);
      this.arriving = run;
    } else if (cur) {
      const live = this.runs.filter((r) => r.text === cur.text);
      const lastRight = live.length > 0 ? Math.max(...live.map((r) => r.x + r.w)) : -Infinity;
      if (lastRight < w - w * GAP_F) {
        this.runs.push({ text: cur.text, color: cur.color, x: w, w: g.measureText(cur.text).width });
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
