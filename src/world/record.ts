// The record projection: the room's history as a GROOVE — an Archimedean
// spiral wound in play order from the outer edge in toward the label, the
// event horizon. Doors peel off tangentially to satellite discs orbiting
// beyond the rim; the whole thing spins, and a hand may scrub it.
import type { TapestryModel, TapestryView, WalkTarget } from './tapestry-model';

const DIM = '#8a7a96';
const EDGE = '#4a4152';
const INK = '#cdbcd9';
const PURPLE = '#a05ad6';
const GROOVE = '#3a3142';

export class RecordView implements TapestryView {
  active = false;
  onWalk: ((t: WalkTarget) => void) | null = null;
  private m: TapestryModel | null = null;
  private phase = 0;
  private spin = 0.12; // rev/s at rest
  private vel = 0.12;
  private turns = 7;
  private grab: { a: number; lastMs: number; moved: number } | null = null;
  private pinch: { d: number } | null = null;
  private pts = new Map<number, { x: number; y: number }>();
  private lastMs = 0;
  private hits: { x: number; y: number; r: number; t: WalkTarget }[] = [];

  constructor(private readonly canvas: HTMLCanvasElement) {
    const angleOf = (e: PointerEvent): number => {
      const r = canvas.getBoundingClientRect();
      return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pts.size === 2) {
        const [a, b] = [...this.pts.values()];
        if (a && b) this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
        this.grab = null;
      } else {
        this.grab = { a: angleOf(e), lastMs: performance.now(), moved: 0 };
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
            this.turns = Math.min(14, Math.max(3, this.turns * (d / this.pinch.d)));
            this.pinch = { d };
          }
        }
        return;
      }
      const g = this.grab;
      if (!g) return;
      const now = performance.now();
      const dt = Math.max(1, now - g.lastMs) / 1000;
      const a = angleOf(e);
      let da = a - g.a;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      g.moved += Math.abs(da) * 60;
      this.phase += da / (Math.PI * 2);
      this.vel = da / (Math.PI * 2) / dt;
      g.a = a;
      g.lastMs = now;
    });
    const up = (e: PointerEvent): void => {
      if (!this.active) return;
      const wasTap = this.grab !== null && (this.grab.moved ?? 0) < 6 && this.pts.size === 1;
      this.pts.delete(e.pointerId);
      if (this.pts.size < 2) this.pinch = null;
      if (this.pts.size === 0) this.grab = null;
      if (wasTap) {
        const r = this.canvas.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        const hit = this.hits.find((hh) => Math.hypot(x - hh.x, y - hh.y) <= hh.r + 8);
        if (hit) this.onWalk?.(hit.t);
      }
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', (e) => {
      this.pts.delete(e.pointerId);
      this.pinch = null;
      this.grab = null;
    });
  }

  walkPoints(): { x: number; y: number; code: string; sealed: boolean }[] {
    return this.hits.map((h) => ({ x: h.x, y: h.y, code: h.t.code, sealed: h.t.sealed }));
  }

  setModel(m: TapestryModel): void {
    this.m = m;
  }

  /** Groove point for progress s in [0,1]: outer edge in toward the label. */
  private groove(s: number, cx: number, cy: number, rOut: number, rIn: number): { x: number; y: number } {
    const r = rOut - s * 0.7 * (rOut - rIn);
    const a = this.phase * Math.PI * 2 + s * this.turns * Math.PI * 2;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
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
    if (!this.grab) {
      this.vel += (this.spin - this.vel) * (1 - Math.exp(-dt / 0.8));
      this.phase += this.vel * dt;
    }
    g.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.36;
    const rOut = R * 0.96;
    const rIn = R * 0.34;
    const span = Math.max(60000, m.t1 - m.t0);
    const sOf = (t: number): number => Math.min(1, Math.max(0, (t - m.t0) / span));
    // the disc + the label (event horizon)
    g.fillStyle = '#100b13';
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = EDGE;
    g.lineWidth = Math.max(1, dpr);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, rIn * 0.82, 0, Math.PI * 2);
    g.strokeStyle = EDGE;
    g.stroke();
    // the groove, in play order
    g.strokeStyle = GROOVE;
    g.lineWidth = Math.max(1, 1.2 * dpr);
    g.beginPath();
    const STEPS = 240;
    for (let i = 0; i <= STEPS; i += 1) {
      const p = this.groove(i / STEPS, cx, cy, rOut, rIn);
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.stroke();
    // beads on the groove
    for (const b of m.beads) {
      const s = sOf(b.at);
      const p = this.groove(s, cx, cy, rOut, rIn);
      g.globalAlpha = b.gone ? 0.3 : 1;
      g.fillStyle = b.color;
      if (b.kind === 'take') {
        const s1 = Math.min(1, s + (b.dur ?? 1000) / span);
        g.strokeStyle = b.color;
        g.lineWidth = Math.max(2, 2.6 * dpr);
        g.beginPath();
        const n = Math.max(2, Math.round((s1 - s) * STEPS) + 2);
        for (let i = 0; i <= n; i += 1) {
          const p2 = this.groove(s + ((s1 - s) * i) / n, cx, cy, rOut, rIn);
          if (i === 0) g.moveTo(p2.x, p2.y);
          else g.lineTo(p2.x, p2.y);
        }
        g.stroke();
      } else if (b.kind === 'door') {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(Math.PI / 4);
        g.fillRect(-3 * dpr, -3 * dpr, 6 * dpr, 6 * dpr);
        g.restore();
      } else {
        g.beginPath();
        g.arc(p.x, p.y, (b.kind === 'glint' ? 3 : 1.8) * dpr, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    // now: the playhead at the groove's inner end
    const pNow = this.groove(1, cx, cy, rOut, rIn);
    g.fillStyle = '#e8dcef';
    g.beginPath();
    g.arc(pNow.x, pNow.y, 3 * dpr, 0, Math.PI * 2);
    g.fill();
    // satellites: doors peeling off to their own discs
    this.hits = [];
    const satR = R * 0.16;
    const orbit = R * 1.24;
    g.font = `${String(Math.round(Math.min(12 * dpr, satR * 0.5)))}px ui-monospace, Menlo, monospace`;
    g.textAlign = 'center';
    for (const sp of m.spurs) {
      const s = sOf(sp.at);
      const p = this.groove(s, cx, cy, rOut, rIn);
      const a = this.phase * Math.PI * 2 + s * this.turns * Math.PI * 2;
      const sx = cx + orbit * Math.cos(a);
      const sy = cy + orbit * Math.sin(a);
      g.strokeStyle = sp.sealed ? EDGE : PURPLE;
      g.lineWidth = Math.max(1, 1.2 * dpr);
      if (sp.sealed) g.setLineDash([3 * dpr, 4 * dpr]);
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.quadraticCurveTo((p.x + sx) / 2 + (sy - p.y) * 0.15, (p.y + sy) / 2 - (sx - p.x) * 0.15, sx, sy);
      g.stroke();
      g.beginPath();
      g.arc(sx, sy, satR, 0, Math.PI * 2);
      if (sp.sealed) {
        g.stroke();
      } else {
        g.fillStyle = '#100b13';
        g.fill();
        g.stroke();
        g.beginPath();
        g.arc(sx, sy, satR * 0.45, 0, Math.PI * 2);
        g.strokeStyle = GROOVE;
        g.stroke();
      }
      g.setLineDash([]);
      g.fillStyle = sp.sealed ? DIM : INK;
      g.fillText(`${sp.sealed ? '🔒' : sp.dir === 'home' ? '⌂' : '⇒'} ${sp.label.slice(0, 14)}`, sx, sy + satR + 12 * dpr);
      this.hits.push({ x: sx / dpr, y: sy / dpr, r: satR / dpr, t: { link: sp.link, sealed: sp.sealed, code: sp.code } });
    }
    // the label wears the room's name
    g.fillStyle = DIM;
    g.textAlign = 'center';
    g.fillText(m.room.slice(0, 16), cx, cy + 4 * dpr);
    g.textAlign = 'left';
  }
}
