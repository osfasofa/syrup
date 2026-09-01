// The lanes projection: threads through time, git-flow flavoured. The
// centre lane is this room; children peel down, home peels up; held lanes
// run solid to the right edge, sealed ones dash and fade after a span.
import type { TapestryModel, TapestryView, WalkTarget } from './tapestry-model';

const DIM = '#8a7a96';
const EDGE = '#4a4152';
const INK = '#cdbcd9';
const PURPLE = '#a05ad6';

export class LanesView implements TapestryView {
  active = false;
  onWalk: ((t: WalkTarget) => void) | null = null;
  private m: TapestryModel | null = null;
  private view0 = 0;
  private pxPerSec = 1;
  private fitted = false;
  private vel = 0;
  private grab: { x: number; lastMs: number; moved: number } | null = null;
  private pinch: { d: number } | null = null;
  private pts = new Map<number, { x: number; y: number }>();
  private lastMs = 0;
  private hits: { x0: number; x1: number; y0: number; y1: number; t: WalkTarget }[] = [];

  constructor(private readonly canvas: HTMLCanvasElement) {
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pts.size === 2) {
        const [a, b] = [...this.pts.values()];
        if (a && b) this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
        this.grab = null;
      } else {
        this.grab = { x: e.clientX, lastMs: performance.now(), moved: 0 };
        this.vel = 0;
      }
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic */
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.active || !this.pts.has(e.pointerId)) return;
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.pts.size === 2) {
        const [a, b] = [...this.pts.values()];
        if (a && b) {
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d > 8 && this.pinch.d > 8) {
            this.pxPerSec = Math.min(200, Math.max(0.002, this.pxPerSec * (d / this.pinch.d)));
            this.pinch = { d };
          }
        }
        return;
      }
      const g = this.grab;
      if (!g) return;
      const now = performance.now();
      const dt = Math.max(1, now - g.lastMs) / 1000;
      const dx = e.clientX - g.x;
      g.moved += Math.abs(dx);
      this.view0 -= (dx / this.pxPerSec) * 1000;
      this.vel = -dx / dt;
      g.x = e.clientX;
      g.lastMs = now;
    });
    const up = (e: PointerEvent): void => {
      if (!this.active) return;
      const wasTap = this.grab !== null && (this.grab.moved ?? 0) < 8 && this.pts.size === 1;
      this.pts.delete(e.pointerId);
      if (this.pts.size < 2) this.pinch = null;
      if (this.pts.size === 0) this.grab = null;
      if (wasTap) {
        const r = this.canvas.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        const hit = this.hits.find((hh) => x >= hh.x0 && x <= hh.x1 && y >= hh.y0 && y <= hh.y1);
        if (hit) this.onWalk?.(hit.t);
      }
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', (e) => {
      this.pts.delete(e.pointerId);
      this.pinch = null;
      this.grab = null;
    });
    // a desk zooms with the wheel, anchored at the cursor's moment
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.active) return;
        e.preventDefault();
        const r = canvas.getBoundingClientRect();
        const x = e.clientX - r.left;
        const tAt = this.view0 + (x / this.pxPerSec) * 1000;
        this.pxPerSec = Math.min(200, Math.max(0.002, this.pxPerSec * Math.exp(-e.deltaY * 0.0018)));
        this.view0 = tAt - (x / this.pxPerSec) * 1000;
      },
      { passive: false },
    );
  }

  walkPoints(): { x: number; y: number; code: string; sealed: boolean }[] {
    return this.hits.map((h) => ({ x: (h.x0 + Math.min(h.x1, h.x0 + 120)) / 2, y: (h.y0 + h.y1) / 2, code: h.t.code, sealed: h.t.sealed }));
  }

  setModel(m: TapestryModel): void {
    this.m = m;
    if (!this.fitted) {
      this.fitted = true;
      const span = Math.max(60000, m.t1 - m.t0);
      this.pxPerSec = ((this.canvas.clientWidth || 320) * 0.82) / (span / 1000);
      this.view0 = m.t0 - span * 0.06;
    }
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
    const m = this.m;
    if (!g || !m) return;
    const dtRaw = this.lastMs === 0 ? 1 / 60 : (nowMs - this.lastMs) / 1000;
    const dt = Number.isFinite(dtRaw) ? Math.min(0.25, Math.max(0, dtRaw)) : 1 / 60;
    this.lastMs = nowMs;
    if (!this.grab && Math.abs(this.vel) > 1) {
      this.view0 += ((this.vel * dt) / this.pxPerSec) * 1000;
      this.vel *= Math.exp(-dt / 0.3);
    }
    const span = Math.max(60000, m.t1 - m.t0);
    this.view0 = Math.min(m.t1, Math.max(m.t0 - span * 0.5, this.view0));
    g.clearRect(0, 0, w, h);
    const px = (t: number): number => (((t - this.view0) / 1000) * this.pxPerSec) * dpr;
    const homes = m.spurs.filter((sp) => sp.dir === 'home');
    const kids = m.spurs.filter((sp) => sp.dir === 'child');
    const laneGap = Math.min(h * 0.16, Math.max(24 * dpr, h / (homes.length + kids.length + 2)));
    const cy = h * (homes.length > 0 ? 0.4 : 0.28);
    this.hits = [];
    g.font = `${String(Math.round(Math.min(13 * dpr, laneGap * 0.5)))}px ui-monospace, Menlo, monospace`;
    g.textBaseline = 'bottom';
    const lane = (sp: (typeof m.spurs)[number], y: number): void => {
      const x = px(sp.at);
      g.strokeStyle = sp.sealed ? EDGE : PURPLE;
      g.lineWidth = Math.max(1, 1.4 * dpr);
      g.beginPath();
      g.moveTo(x, cy);
      g.quadraticCurveTo(x + 24 * dpr, y, x + 48 * dpr, y);
      if (sp.sealed) {
        g.stroke();
        g.setLineDash([4 * dpr, 5 * dpr]);
        g.beginPath();
        g.moveTo(x + 48 * dpr, y);
        g.lineTo(x + 48 * dpr + w * 0.14, y);
        g.stroke();
        g.setLineDash([]);
      } else {
        g.lineTo(w, y);
        g.stroke();
      }
      g.fillStyle = sp.sealed ? DIM : INK;
      g.fillText(`${sp.sealed ? '🔒 ' : ''}${sp.label}`, Math.max(4 * dpr, x + 52 * dpr), y - 3 * dpr);
      this.hits.push({ x0: Math.max(0, x / dpr), x1: this.canvas.clientWidth, y0: y / dpr - 14, y1: y / dpr + 10, t: { link: sp.link, sealed: sp.sealed, code: sp.code } });
    };
    homes.forEach((sp, i) => {
      lane(sp, cy - laneGap * (i + 1));
    });
    kids.forEach((sp, i) => {
      lane(sp, cy + laneGap * (i + 1));
    });
    // the centre thread
    g.strokeStyle = INK;
    g.lineWidth = Math.max(1, 1.6 * dpr);
    g.beginPath();
    g.moveTo(px(m.t0), cy);
    g.lineTo(px(m.t1), cy);
    g.stroke();
    g.fillStyle = DIM;
    g.fillText(m.room, Math.max(4 * dpr, px(m.t0)), cy - 4 * dpr);
    for (const b of m.beads) {
      const x = px(b.at);
      if (x < -20 || x > w + 20) continue;
      g.globalAlpha = b.gone ? 0.3 : 1;
      g.fillStyle = b.color;
      g.strokeStyle = b.color;
      if (b.kind === 'take') {
        const len = Math.max(4 * dpr, ((b.dur ?? 1000) / 1000) * this.pxPerSec * dpr);
        g.fillRect(x, cy - 2.5 * dpr, len, 5 * dpr);
      } else if (b.kind === 'door') {
        g.save();
        g.translate(x, cy);
        g.rotate(Math.PI / 4);
        g.fillRect(-3.5 * dpr, -3.5 * dpr, 7 * dpr, 7 * dpr);
        g.restore();
      } else if (b.kind === 'glint') {
        g.beginPath();
        g.arc(x, cy, 3.5 * dpr, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillRect(x, cy - 4 * dpr, Math.max(1, 1.4 * dpr), 8 * dpr);
      }
      g.globalAlpha = 1;
    }
    // now
    g.fillStyle = '#e8dcef';
    g.beginPath();
    g.arc(px(m.t1), cy, 3 * dpr, 0, Math.PI * 2);
    g.fill();
  }
}
