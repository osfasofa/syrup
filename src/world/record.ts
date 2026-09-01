// The record projection: the room's history as a GROOVE — an Archimedean
// spiral wound in play order from the outer edge in toward the label, the
// event horizon. Branch nodes sit STATIC like tonearms while their threads
// track the spinning groove; they can be dragged into a constellation of
// your own, and a tap ZOOMS INTO a node — a look inside without travel.
import { DISC_FORMATS, discGeo, drawDisc, grooveR, type DiscGeo } from './disc';
import type { TapestryModel, TapestrySpur, TapestryView, WalkTarget } from './tapestry-model';

const DIM = '#8a7a96';
const EDGE = '#4a4152';
const INK = '#cdbcd9';
const PURPLE = '#a05ad6';
const GROOVE = '#3a3142';

export interface PeekBead {
  at: number; // absolute ms — every spool shares the one clock
  kind: 'tick' | 'take' | 'door' | 'glint';
  dur?: number;
  color: string;
}
export interface PeekModel {
  t0: number;
  beads: PeekBead[];
  spurs: TapestrySpur[];
}

interface Sat {
  spur: TapestrySpur;
  ux: number; // position from centre, in units of R
  uy: number;
}

export class RecordView implements TapestryView {
  active = false;
  onWalk: ((t: WalkTarget) => void) | null = null;
  /** A look inside a held room without walking in (lazy: on request). */
  peek: ((link: string) => Promise<PeekModel | null>) | null = null;
  /** The constellation persists: main saves what the hand arranges. */
  onArrange: ((positions: Record<string, { ux: number; uy: number }>) => void) | null = null;
  positions: Record<string, { ux: number; uy: number }> = {};

  private m: TapestryModel | null = null;
  private sats: Sat[] = [];
  private phase = 0;
  private spin = 0.12;
  private vel = 0.12;
  private turns = 7;
  private grab: { a: number; lastMs: number; moved: number } | null = null;
  private satDrag: { sat: Sat; moved: number } | null = null;
  private pinch: { d: number } | null = null;
  private pts = new Map<number, { x: number; y: number }>();
  private lastMs = 0;
  private hits: { x: number; y: number; r: number; sat: Sat }[] = [];
  private focus: { spur: TapestrySpur; state: 'loading' | 'locked' | 'ready' | 'unknown'; peeked: PeekModel | null } | null = null;
  private focusWalk: { x: number; y: number; w: number; h: number } | null = null;
  private focusCenter: { x: number; y: number; w: number; h: number } | null = null;
  /** SPOOL RELATIVITY: the frame of reference — null is your own room. */
  private frameModel: TapestryModel | null = null;
  private frameVia: { at: number; from: string } | null = null;
  private backHit: { x: number; y: number; w: number; h: number } | null = null;
  private focusR = 0;
  private geo = { cx: 0, cy: 0, R: 1, dpr: 1 };
  /** 45 or 33 — the record's format (hole and label sizes). */
  fmt: '45' | '33' = '45';

  constructor(private readonly canvas: HTMLCanvasElement) {
    const angleOf = (e: PointerEvent): number => {
      const r = canvas.getBoundingClientRect();
      return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
    };
    const local = (e: PointerEvent): { x: number; y: number } => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic */
      }
      if (this.focus) return; // focused: taps decide on release
      if (this.pts.size === 2) {
        const [a, b] = [...this.pts.values()];
        if (a && b) this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
        this.grab = null;
        this.satDrag = null;
        return;
      }
      const pt = local(e);
      const hit = this.hits.find((hh) => Math.hypot(pt.x - hh.x, pt.y - hh.y) <= hh.r + 8);
      if (hit) {
        this.satDrag = { sat: hit.sat, moved: 0 };
        return;
      }
      this.grab = { a: angleOf(e), lastMs: performance.now(), moved: 0 };
      this.vel = 0;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.active || !this.pts.has(e.pointerId)) return;
      const prev = this.pts.get(e.pointerId);
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.focus) return;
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
      if (this.satDrag && prev) {
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        this.satDrag.moved += Math.abs(dx) + Math.abs(dy);
        const { R, dpr } = this.geo;
        this.satDrag.sat.ux += (dx * dpr) / R;
        this.satDrag.sat.uy += (dy * dpr) / R;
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
      const pt = local(e);
      const single = this.pts.size === 1;
      this.pts.delete(e.pointerId);
      if (this.pts.size < 2) this.pinch = null;
      if (this.focus && single) {
        // in the zoom: walk in, or make it the centre; anything else steps out
        const fw = this.focusWalk;
        const fc = this.focusCenter;
        if (fw && pt.x >= fw.x && pt.x <= fw.x + fw.w && pt.y >= fw.y && pt.y <= fw.y + fw.h && this.focus.state !== 'locked') {
          const sp = this.focus.spur;
          this.onWalk?.({ link: sp.link, sealed: sp.sealed, code: sp.code });
        } else if (fc && pt.x >= fc.x && pt.x <= fc.x + fc.w && pt.y >= fc.y && pt.y <= fc.y + fc.h && this.focus.state === 'ready' && this.focus.peeked) {
          this.centreOn(this.focus.spur, this.focus.peeked);
          this.focus = null;
        } else if (Math.hypot(pt.x - this.geo.cx / this.geo.dpr, pt.y - this.geo.cy / this.geo.dpr) > this.focusR) {
          this.focus = null;
        }
        return;
      }
      // framed elsewhere: the back pill returns the frame to your room
      if (this.backHit && single) {
        const bh = this.backHit;
        if (pt.x >= bh.x && pt.x <= bh.x + bh.w && pt.y >= bh.y && pt.y <= bh.y + bh.h) {
          this.pts.delete(e.pointerId);
          this.frameModel = null;
          this.frameVia = null;
          if (this.m) this.setModel(this.m);
          return;
        }
      }
      if (this.satDrag) {
        const drag = this.satDrag;
        this.satDrag = null;
        if (drag.moved < 6) {
          this.openFocus(drag.sat.spur);
        } else {
          const out: Record<string, { ux: number; uy: number }> = { ...this.positions };
          for (const st of this.sats) out[st.spur.code] = { ux: st.ux, uy: st.uy };
          this.positions = out;
          this.onArrange?.(out);
        }
        return;
      }
      if (this.pts.size === 0) this.grab = null;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', (e) => {
      this.pts.delete(e.pointerId);
      this.pinch = null;
      this.grab = null;
      this.satDrag = null;
    });
    // a desk zooms with the wheel: groove density, like the pinch
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || this.focus) return;
        e.preventDefault();
        this.turns = Math.min(14, Math.max(3, this.turns * Math.exp(-e.deltaY * 0.0018)));
      },
      { passive: false },
    );
  }

  /** The frame shift: the viewed spool becomes the main disc — its own
   *  timeline, its own doors — without anyone travelling anywhere. */
  private centreOn(spur: TapestrySpur, peeked: PeekModel): void {
    const now = Date.now();
    this.frameModel = {
      t0: peeked.t0,
      t1: now,
      room: spur.label || spur.code,
      code: spur.code,
      beads: peeked.beads.map((b) => ({ at: b.at, kind: b.kind, dur: b.dur, color: b.color, gone: false })),
      spurs: peeked.spurs,
    };
    this.frameVia = { at: spur.at, from: this.m?.room ?? 'your room' };
    // fresh satellites for the fresh frame (session-local positions)
    this.sats = peeked.spurs.map((sp2, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(3, peeked.spurs.length);
      return { spur: sp2, ux: Math.cos(a) * 1.28, uy: Math.sin(a) * 1.28 };
    });
  }

  private openFocus(spur: TapestrySpur): void {
    if (spur.sealed) {
      this.focus = { spur, state: 'locked', peeked: null };
      return;
    }
    this.focus = { spur, state: 'loading', peeked: null };
    const want = spur.code;
    if (!this.peek) {
      this.focus = { spur, state: 'unknown', peeked: null };
      return;
    }
    void this.peek(spur.link).then((pm) => {
      if (this.focus?.spur.code !== want) return;
      this.focus = { spur, state: pm ? 'ready' : 'unknown', peeked: pm };
    });
  }

  /** For the harness: where the nodes sit, and what the zoom shows. */
  walkPoints(): { x: number; y: number; code: string; sealed: boolean }[] {
    return this.hits.map((h) => ({ x: h.x, y: h.y, code: h.sat.spur.code, sealed: h.sat.spur.sealed }));
  }
  focusInfo(): { code: string; state: string; beads: number; walkAt: { x: number; y: number } | null; centerAt: { x: number; y: number } | null } | null {
    if (!this.focus) return null;
    const fw = this.focusWalk;
    const fc = this.focusCenter;
    return {
      code: this.focus.spur.code,
      state: this.focus.state,
      beads: this.focus.peeked?.beads.length ?? 0,
      walkAt: fw ? { x: fw.x + fw.w / 2, y: fw.y + fw.h / 2 } : null,
      centerAt: fc ? { x: fc.x + fc.w / 2, y: fc.y + fc.h / 2 } : null,
    };
  }
  frameInfo(): { center: string; backAt: { x: number; y: number } | null } {
    const bh = this.backHit;
    return {
      center: this.frameModel?.code ?? 'here',
      backAt: bh ? { x: bh.x + bh.w / 2, y: bh.y + bh.h / 2 } : null,
    };
  }

  setModel(m: TapestryModel): void {
    if (this.m && this.m.code !== m.code) {
      // you actually travelled: the new room is the frame again
      this.frameModel = null;
      this.frameVia = null;
    }
    this.m = m;
    if (this.frameModel) return; // framed elsewhere: keep that constellation
    const keep = new Map(this.sats.map((st) => [st.spur.code, st]));
    this.sats = m.spurs.map((spur, i) => {
      const kept = keep.get(spur.code);
      const stored = this.positions[spur.code];
      if (kept) return { spur, ux: kept.ux, uy: kept.uy };
      if (stored) return { spur, ux: stored.ux, uy: stored.uy };
      const a = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(3, m.spurs.length);
      return { spur, ux: Math.cos(a) * 1.28, uy: Math.sin(a) * 1.28 };
    });
    if (this.focus && !m.spurs.some((sp) => sp.code === this.focus?.spur.code)) this.focus = null;
  }

  private groove(s: number, cx: number, cy: number, dg: DiscGeo, phase = this.phase, turns = this.turns): { x: number; y: number } {
    const r = grooveR(s, dg);
    const a = phase * Math.PI * 2 + s * turns * Math.PI * 2;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  }

  /** For the harness: how truly the groove merges into its circles. */
  discProbe(): { fmt: string; r0Err: number; r1Err: number } {
    const dg = discGeo(DISC_FORMATS[this.fmt], 100);
    return {
      fmt: this.fmt,
      r0Err: Math.abs(grooveR(0, dg) - dg.rimR),
      r1Err: Math.abs(grooveR(1, dg) - dg.labelR),
    };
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
    const m = this.frameModel ?? this.m;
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
    const R = Math.min(w, h) * 0.33;
    this.geo = { cx, cy, R, dpr };
    const dg = discGeo(DISC_FORMATS[this.fmt], R);
    const span = Math.max(60000, m.t1 - m.t0);
    const sOf = (t: number): number => Math.min(1, Math.max(0, (t - m.t0) / span));
    g.lineWidth = Math.max(1, dpr);
    drawDisc(g, cx, cy, dg, EDGE);
    g.strokeStyle = GROOVE;
    g.lineWidth = Math.max(1, 1.2 * dpr);
    g.beginPath();
    const STEPS = 240;
    for (let i = 0; i <= STEPS; i += 1) {
      const p = this.groove(i / STEPS, cx, cy, dg);
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.stroke();
    for (const b of m.beads) {
      const s = sOf(b.at);
      const p = this.groove(s, cx, cy, dg);
      g.globalAlpha = b.gone ? 0.3 : 1;
      g.fillStyle = b.color;
      if (b.kind === 'take') {
        const s1 = Math.min(1, s + (b.dur ?? 1000) / span);
        g.strokeStyle = b.color;
        g.lineWidth = Math.max(2, 2.6 * dpr);
        g.beginPath();
        const n = Math.max(2, Math.round((s1 - s) * STEPS) + 2);
        for (let i = 0; i <= n; i += 1) {
          const p2 = this.groove(s + ((s1 - s) * i) / n, cx, cy, dg);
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
    const pNow = this.groove(1, cx, cy, dg);
    g.fillStyle = '#e8dcef';
    g.beginPath();
    g.arc(pNow.x, pNow.y, 3 * dpr, 0, Math.PI * 2);
    g.fill();
    // STATIC nodes, tonearm threads tracking the spinning groove
    this.hits = [];
    const satR = R * 0.16;
    g.font = `${String(Math.round(Math.min(12 * dpr, satR * 0.5)))}px ui-monospace, Menlo, monospace`;
    g.textAlign = 'center';
    for (const st of this.sats) {
      const sp = st.spur;
      const s = sOf(sp.at);
      const p = this.groove(s, cx, cy, dg);
      let sx = cx + st.ux * R;
      let sy = cy + st.uy * R;
      const margin = satR * 1.5;
      sx = Math.min(w - margin, Math.max(margin, sx));
      sy = Math.min(h - margin - 12 * dpr, Math.max(margin, sy));
      g.strokeStyle = sp.sealed ? EDGE : PURPLE;
      g.lineWidth = Math.max(1, 1.2 * dpr);
      if (sp.sealed) g.setLineDash([3 * dpr, 4 * dpr]);
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.quadraticCurveTo((p.x + sx) / 2 + (sy - p.y) * 0.15, (p.y + sy) / 2 - (sx - p.x) * 0.15, sx, sy);
      g.stroke();
      if (sp.sealed) {
        g.beginPath();
        g.arc(sx, sy, satR, 0, Math.PI * 2);
        g.stroke();
      } else {
        const sg = discGeo(DISC_FORMATS['45'], satR / 0.96);
        drawDisc(g, sx, sy, sg, sp.sealed ? EDGE : PURPLE);
      }
      g.setLineDash([]);
      g.fillStyle = sp.sealed ? DIM : INK;
      g.fillText(`${sp.sealed ? '🔒' : sp.dir === 'home' ? '⌂' : '⇒'} ${sp.label.slice(0, 14)}`, sx, sy + satR + 12 * dpr);
      this.hits.push({ x: sx / dpr, y: sy / dpr, r: satR / dpr, sat: st });
    }
    g.fillStyle = DIM;
    g.fillText(m.room.slice(0, 16), cx, cy + 4 * dpr);
    g.textAlign = 'left';
    // relativity furniture: where the frames touch, and the way back
    this.backHit = null;
    if (this.frameModel && this.frameVia) {
      const sv = sOf(this.frameVia.at);
      const pv = this.groove(sv, cx, cy, dg);
      g.fillStyle = INK;
      g.save();
      g.translate(pv.x, pv.y);
      g.rotate(Math.PI / 4);
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1, dpr);
      g.strokeRect(-4 * dpr, -4 * dpr, 8 * dpr, 8 * dpr);
      g.restore();
      g.font = `${String(Math.round(12 * dpr))}px ui-monospace, Menlo, monospace`;
      const back = `⌂ back to ${this.frameVia.from.slice(0, 14)}`;
      g.fillStyle = PURPLE;
      g.fillText(back, 8 * dpr, 16 * dpr);
      const bw = g.measureText(back).width;
      this.backHit = { x: 4 / 1, y: 2, w: (bw + 12 * dpr) / dpr, h: 24 };
    }
    // ---------------- the zoom: a look inside, no travel
    const f = this.focus;
    this.focusWalk = null;
    this.focusR = 0;
    if (f) {
      g.fillStyle = 'rgba(10, 6, 12, 0.82)';
      g.fillRect(0, 0, w, h);
      const R2 = Math.min(w, h) * 0.3;
      this.focusR = (R2 * 1.35) / dpr;
      g.beginPath();
      g.arc(cx, cy, R2, 0, Math.PI * 2);
      if (f.state === 'locked') {
        g.strokeStyle = EDGE;
        g.lineWidth = Math.max(1, 1.4 * dpr);
        g.setLineDash([4 * dpr, 5 * dpr]);
        g.stroke();
        g.setLineDash([]);
      } else {
        const dg2 = discGeo(DISC_FORMATS[this.fmt], R2 / 0.96);
        g.lineWidth = Math.max(1, 1.4 * dpr);
        drawDisc(g, cx, cy, dg2, PURPLE);
        // its own groove, beaded from the peek
        g.strokeStyle = GROOVE;
        g.lineWidth = Math.max(1, 1.1 * dpr);
        g.beginPath();
        for (let i = 0; i <= 200; i += 1) {
          const p = this.groove(i / 200, cx, cy, dg2, this.phase * 0.6, 5);
          if (i === 0) g.moveTo(p.x, p.y);
          else g.lineTo(p.x, p.y);
        }
        g.stroke();
        const pk = f.peeked;
        if (pk) {
          const pSpan = Math.max(60000, Date.now() - pk.t0);
          for (const pb of pk.beads) {
            const ps = Math.min(1, Math.max(0, (pb.at - pk.t0) / pSpan));
            const p = this.groove(ps, cx, cy, dg2, this.phase * 0.6, 5);
            g.fillStyle = pb.color;
            g.beginPath();
            g.arc(p.x, p.y, (pb.kind === 'take' ? 3.2 : 2.2) * dpr, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
      g.textAlign = 'center';
      g.font = `${String(Math.round(13 * dpr))}px ui-monospace, Menlo, monospace`;
      g.fillStyle = f.state === 'locked' ? DIM : INK;
      g.fillText(`${f.state === 'locked' ? '🔒 ' : ''}${(f.spur.label || f.spur.code).slice(0, 20)}`, cx, cy - 4 * dpr);
      g.fillStyle = DIM;
      const sub = f.state === 'locked' ? 'the key comes from a person' : f.state === 'loading' ? 'listening at the door…' : f.state === 'unknown' ? 'nothing could be heard' : `${String(f.peeked?.beads.length ?? 0)} on its tape`;
      g.fillText(sub, cx, cy + 14 * dpr);
      this.focusCenter = null;
      if (f.state !== 'locked') {
        const wt = '⇒ walk in';
        g.fillStyle = PURPLE;
        g.fillText(wt, cx, cy + R2 + 22 * dpr);
        const tw = g.measureText(wt).width;
        this.focusWalk = { x: (cx - tw / 2 - 10 * dpr) / dpr, y: (cy + R2 + 8 * dpr) / dpr, w: (tw + 20 * dpr) / dpr, h: 26 };
        if (f.state === 'ready') {
          const ct = '◉ make it the centre';
          g.fillStyle = INK;
          g.fillText(ct, cx, cy + R2 + 44 * dpr);
          const cw = g.measureText(ct).width;
          this.focusCenter = { x: (cx - cw / 2 - 10 * dpr) / dpr, y: (cy + R2 + 30 * dpr) / dpr, w: (cw + 20 * dpr) / dpr, h: 26 };
        }
      }
      g.textAlign = 'left';
    }
  }
}
