// The platter — SYRUP's hero interaction (CHARTER.md §2.1). One canvas disc
// that is both the state display (turning = the record is turning, always)
// and the instrument: grab it and the record follows your hand; a still
// finger holds it; let go and the motor pulls it back to speed, or, motor
// off, it coasts to a stop. Backspin it and it comes back through zero.
//
// The platter produces a SPEED into the deck's capstan, never a position —
// which is what makes it sound like a record and not a slider. The pointer
// handling is the recorder's reel (the platform's src/reel/wheel.ts), which
// has been shipping since its MR milestone and had already solved the stale
// fling, the resting finger and the backgrounded tab; the motor is ours
// (./motor.ts).
import { isFling } from '@sk/motion/physics';
import { REST_EPS, step, TURNTABLE, type MotorSpec, type PlatterState } from './motor';

/** 33⅓ rpm: one turn every 1.8 s at 1×. */
const NOMINAL_RPS = 100 / 180;
/** Velocity smoothing while grabbed, seconds. Short: the hand is in charge. */
const GRAB_TAU = 0.045;
/** A finger that has not moved for this long reads as holding the platter still. */
const STILL_S = 0.06;

export interface PlatterEvents {
  /** A new rate for the deck, already clamped to ±`max`. */
  onSpeed(rate: number): void;
  /** The platter started moving from rest (a hand, or the motor). */
  onEngage(): void;
  /** Motor off, hand off, and the platter has stopped. */
  onRest(): void;
}

/** Where the head is on the record, as the groove sees it. */
export interface Groove {
  /** 0 at the outer edge (the start), 1 at the label (the end). */
  progress: number;
  /** Turns of groove the record has: its length at 1×, one turn per 1.8 s. */
  turns: number;
  /** A held chop: the looped stretch, as progress fractions. */
  loop: { in: number; out: number } | null;
  /** The record's own loop-in/out, as progress fractions; null = the whole record. */
  region: { in: number; out: number } | null;
  /** The deck's output peak, linear 0…1: the stylus's brightness. */
  level: number;
}

/** Level → brightness: 0 at −48 dBFS, 1 at 0 dBFS, with a floor so a silent
 *  stylus can still be found on the groove. */
const LEVEL_FLOOR_DB = -48;
const STYLUS_FLOOR = 0.12;
function brightness(level: number): number {
  if (!(level > 0)) return STYLUS_FLOOR;
  const db = 20 * Math.log10(level);
  const b = Math.max(0, Math.min(1, 1 - db / LEVEL_FLOOR_DB));
  return STYLUS_FLOOR + (1 - STYLUS_FLOOR) * b;
}

/** How much of the spiral a punched loop is pulled out to occupy. */
const REGION_SPAN = 0.78;
/** Zoom animation time constant, seconds. */
const ZOOM_TAU = 0.12;

/**
 * The groove runs from the disc's outer horizon to the label's edge: the
 * record enters at the rim, winds in, and at the label jumps back out to the
 * rim — a torus seen from above, the loop crossing from the inner horizon to
 * the outer one. The label sits at 0.36 r; the rim stroke at 0.98 r.
 */
const GROOVE_OUT = 0.965;
const GROOVE_IN = 0.385;
/**
 * Phosphor: the head's wake is PAINTED, not computed. A second bitmap in the
 * record's frame keeps what was drawn on it; every frame it is faded toward
 * clear by a fraction set by this time constant, and the head is stamped
 * again. The wake is therefore a record of time, not of path — a bead that
 * lingers burns brighter — and it costs one fade and one stamp per frame.
 * The clock is the record's: the fade is scaled by its speed.
 */
const PHOSPHOR_TAU = 0.55;

export class Platter {
  readonly state: PlatterState = { omega: 0, target: 1, on: false, held: false };
  private groove: Groove | null = null;
  /** 0 = the record laid out as it is; 1 = the loop pulled out like a spring. */
  private zoom = 0;
  /**
   * How hard the slinky pulls, 0…1. A test knob: 0 draws a latched loop at
   * its true size on the spiral; 1 pulls it out to REGION_SPAN. Set from the
   * page's dev controls; the product ships at 1.
   */
  slinky = 1;
  /** The phosphor layer, in the record's frame (unrotated). */
  private readonly trail = document.createElement('canvas');
  private readonly trailCx: CanvasRenderingContext2D;
  private lastDt = 1 / 60;
  private readonly canvas: HTMLCanvasElement;
  private readonly cx: CanvasRenderingContext2D;
  private readonly ev: PlatterEvents;
  private readonly spec: MotorSpec;
  private readonly max: number;
  private angle = 0; // radians, for drawing
  private lastPointerAngle = 0;
  private lastMoveMs = 0;
  private lastFrameMs = 0;
  private lastSent = NaN;
  private engaged = false;
  enabled = true;

  constructor(canvas: HTMLCanvasElement, max: number, ev: PlatterEvents, spec: MotorSpec = TURNTABLE) {
    this.canvas = canvas;
    this.max = max;
    this.ev = ev;
    this.spec = spec;
    const cx = canvas.getContext('2d');
    const tcx = this.trail.getContext('2d');
    if (!cx || !tcx) throw new Error('no 2d context');
    this.cx = cx;
    this.trailCx = tcx;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
    canvas.style.touchAction = 'none'; // the platter is the instrument; never let the browser pan it
  }

  /** The motor's speed: 1 is 33⅓; negative runs the record backwards. */
  setTarget(rate: number): void {
    this.state.target = Math.max(-this.max, Math.min(this.max, rate));
  }

  /** Motor on: pull toward target. Off: brake to a stop. */
  motor(on: boolean): void {
    this.state.on = on;
    if (on) this.engage();
  }

  get held(): boolean {
    return this.state.held;
  }

  /** What is on the record and where the head is; null = a blank disc. */
  setGroove(g: Groove | null): void {
    this.groove = g;
  }

  private engage(): void {
    if (this.engaged) return;
    this.engaged = true;
    this.ev.onEngage();
  }

  private pointerAngle(e: PointerEvent): number {
    const r = this.canvas.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  }

  private down(e: PointerEvent): void {
    if (!this.enabled) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.state.held = true;
    this.state.omega = 0; // finger down = the record is yours, instantly
    this.lastPointerAngle = this.pointerAngle(e);
    this.lastMoveMs = performance.now();
    this.engage();
    this.emit();
  }

  private move(e: PointerEvent): void {
    if (!this.state.held) return;
    const now = performance.now();
    const dt = Math.max(1, now - this.lastMoveMs) / 1000;
    const a = this.pointerAngle(e);
    let d = a - this.lastPointerAngle;
    if (d > Math.PI) d -= 2 * Math.PI;
    else if (d < -Math.PI) d += 2 * Math.PI;
    this.lastPointerAngle = a;
    this.lastMoveMs = now;
    const raw = d / dt / (NOMINAL_RPS * 2 * Math.PI);
    const k = 1 - Math.exp(-dt / GRAB_TAU);
    this.state.omega += k * (raw - this.state.omega);
    this.angle += d;
    this.emit();
  }

  private up(e: PointerEvent): void {
    if (!this.state.held) return;
    this.canvas.releasePointerCapture(e.pointerId);
    this.state.held = false;
    // A hand that rested before lifting is not a fling.
    if (!isFling(performance.now() - this.lastMoveMs)) this.state.omega = 0;
    // From here the motor (on) or the brake (off) owns omega — see tick().
  }

  /** Programmatic fling — the acceptance harness's hand. */
  fling(rate: number): void {
    this.state.held = false;
    this.state.omega = rate;
    this.engage();
  }

  private emit(): void {
    const v = Math.max(-this.max, Math.min(this.max, this.state.omega));
    if (Math.abs(v - this.lastSent) < 1e-4) return;
    this.lastSent = v;
    this.ev.onSpeed(v);
  }

  /** Call once per animation frame (or from any timer): advances the model and draws. */
  tick(nowMs: number): void {
    const dt = this.lastFrameMs === 0 ? 1 / 60 : Math.min(0.25, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    this.lastDt = dt;
    if (this.state.held) {
      // A finger that stops moving must read as holding the record still
      // without waiting for a pointermove.
      if ((nowMs - this.lastMoveMs) / 1000 > STILL_S) {
        this.state.omega *= Math.exp(-dt / GRAB_TAU);
        if (Math.abs(this.state.omega) < 0.01) this.state.omega = 0;
      }
    } else {
      this.state.omega = step(this.state, dt, this.spec);
      this.angle += this.state.omega * NOMINAL_RPS * 2 * Math.PI * dt;
    }
    this.emit();
    // The groove's zoom eases toward "pulled out" while a loop is punched.
    const wantZoom = this.groove?.region ? 1 : 0;
    this.zoom += (wantZoom - this.zoom) * (1 - Math.exp(-dt / ZOOM_TAU));
    if (Math.abs(this.zoom - wantZoom) < 0.002) this.zoom = wantZoom;
    if (this.engaged && !this.state.on && !this.state.held && Math.abs(this.state.omega) < REST_EPS) {
      this.engaged = false;
      this.ev.onRest();
    }
    this.draw();
  }

  private draw(): void {
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = Math.max(1, Math.round(c.clientWidth * dpr));
    if (c.width !== size || c.height !== size) {
      c.width = size;
      c.height = size;
    }
    const g = this.cx;
    const s = c.width;
    const r = s / 2;
    g.clearRect(0, 0, s, s);
    g.save();
    g.translate(r, r);

    // The record.
    g.beginPath();
    g.arc(0, 0, r * 0.98, 0, 2 * Math.PI);
    g.fillStyle = '#151016';
    g.fill();
    g.lineWidth = Math.max(1, s * 0.008);
    g.strokeStyle = '#2b1f33';
    g.stroke();

    g.rotate(this.angle);

    if (this.groove) {
      this.drawGroove(g, r, s, this.groove);
    } else {
      // A blank disc: faint rings, so rotation still reads.
      g.strokeStyle = '#1f1724';
      g.lineWidth = Math.max(1, s * 0.004);
      for (let i = 0; i < 7; i += 1) {
        g.beginPath();
        g.arc(0, 0, r * (GROOVE_IN + i * 0.08), 0, 2 * Math.PI);
        g.stroke();
      }
    }
    // The label, with one bright index so a single glance gives the angle.
    g.beginPath();
    g.arc(0, 0, r * 0.36, 0, 2 * Math.PI);
    g.fillStyle = '#a05ad6';
    g.fill();
    g.beginPath();
    g.arc(r * 0.24, 0, r * 0.05, 0, 2 * Math.PI);
    g.fillStyle = '#e8dcef';
    g.fill();
    // Spindle.
    g.beginPath();
    g.arc(0, 0, r * 0.035, 0, 2 * Math.PI);
    g.fillStyle = '#120c14';
    g.fill();
    g.restore();
  }

  /**
   * The groove: one spiral from the outer edge to the label, as many turns as
   * the record has at 33⅓, drawn flat. The played stretch is a lit pipe
   * with dark walls and a bright core; a held
   * chop lights white; the head is a bead on the groove. In the record's own
   * frame, so it turns with it.
   */
  private drawGroove(g: CanvasRenderingContext2D, r: number, s: number, gr: Groove): void {
    const turns = Math.max(1, gr.turns);
    const p = Math.min(1, Math.max(0, gr.progress));
    // The slinky. With a loop latched, the record is laid out in three
    // stretches of groove: the part before the loop, compressed; the loop,
    // pulled out to REGION_SPAN of the spiral; the part after, compressed.
    // Each compressed end keeps its share of what is left. `zoom` eases
    // between "as it is" and "pulled out". `m` maps record time (0…1) to
    // groove (0…1), and strokes are walked evenly along the GROOVE — walking
    // them evenly in record time put almost no points in the stretched loop
    // and drew it as a polygon.
    const z = this.zoom * Math.max(0, Math.min(1, this.slinky));
    const reg = gr.region;
    const li = reg ? Math.max(0, Math.min(1, reg.in)) : 0;
    const lo = reg ? Math.max(li, Math.min(1, reg.out)) : 1;
    const ends = li + (1 - lo);
    const stretched = reg !== null && z > 0 && lo - li > 0 && ends > 0;
    const span = stretched ? (lo - li) * (1 - z) + REGION_SPAN * z : lo - li;
    const before = stretched ? li * (1 - z) + (((1 - span) * li) / ends) * z : li;
    const after = 1 - before - span;
    const m = (t: number): number => {
      if (!stretched) return t;
      if (t < li) return (t / li) * before;
      if (t <= lo) return before + ((t - li) / (lo - li)) * span;
      return before + span + ((t - lo) / (1 - lo)) * after;
    };
    const spiral = (u: number): [number, number] => {
      const a = u * turns * 2 * Math.PI;
      const rad = r * (GROOVE_OUT + (GROOVE_IN - GROOVE_OUT) * u);
      return [Math.cos(a) * rad, Math.sin(a) * rad];
    };
    const at = (t: number): [number, number] => spiral(m(t));
    /** Flat: the groove is the same width and light the whole way in. The
     *  hook stays so a tunnel can be tried again by changing one line. */
    const near = (): number => 1;
    /** Stroke record-time t0→t1, walked evenly along the groove. */
    const tube = (t0: number, t1: number, width: number, colour: (n: number, a: number) => string, alpha = 1): void => {
      if (t1 <= t0) return;
      const u0 = m(t0);
      const u1 = m(t1);
      const pieces = Math.max(1, Math.ceil((u1 - u0) * turns * 24));
      for (let i = 0; i < pieces; i += 1) {
        const b0 = u0 + ((u1 - u0) * i) / pieces;
        const b1 = u0 + ((u1 - u0) * (i + 1)) / pieces;
        const n = near();
        g.lineWidth = Math.max(0.75, width * n);
        g.strokeStyle = colour(n, alpha);
        const steps = 4;
        g.beginPath();
        for (let k = 0; k <= steps; k += 1) {
          const [x, y] = spiral(b0 + ((b1 - b0) * k) / steps);
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // The whole groove: a dark channel with a faint lip, the same from the
    // outer horizon to the inner one.
    tube(0, 1, s * 0.016, (_n, a) => `rgba(8, 5, 10, ${String(0.9 * a)})`);
    tube(0, 1, s * 0.005, (n, a) => `rgba(130, 105, 150, ${String((0.16 + 0.3 * n) * a)})`);

    // A held chop: the looped stretch, lit softly — a stretch, not a beacon.
    if (gr.loop) {
      const li = Math.max(0, Math.min(1, gr.loop.in));
      const lo = Math.max(li, Math.min(1, gr.loop.out));
      tube(li, lo, s * 0.03, (n, a) => `rgba(232, 220, 239, ${String(0.18 * n * a)})`);
      tube(li, lo, s * 0.007, (n, a) => `rgba(232, 220, 239, ${String(0.45 * n * a)})`);
    }
    // The phosphor: fade what the wake layer holds, stamp the head on it in
    // the record's frame, then lay it over the groove inside the rotation.
    {
      const tc = this.trailCx;
      if (this.trail.width !== s || this.trail.height !== s) {
        this.trail.width = s;
        this.trail.height = s;
      }
      // Decay runs on TAPE time, not wall time: at 1× a wake fades over
      // PHOSPHOR_TAU seconds; slowed, it lingers in proportion; held still,
      // it does not fade at all — the record's own clock, not the room's.
      const fade = 1 - Math.exp((-this.lastDt * Math.abs(this.state.omega)) / PHOSPHOR_TAU);
      tc.globalCompositeOperation = 'destination-out';
      tc.fillStyle = `rgba(0, 0, 0, ${String(fade)})`;
      tc.fillRect(0, 0, s, s);
      tc.globalCompositeOperation = 'source-over';
      // The stylus stamps a point whose brightness is the deck's level: the
      // wake becomes a trace of the sound along the groove.
      const [hx, hy] = spiral(m(p));
      const b = brightness(gr.level);
      const px = Math.max(1.5, s * 0.006);
      tc.fillStyle = `rgba(${String(Math.round(170 + 85 * b))}, ${String(Math.round(120 + 135 * b))}, 255, ${String(0.15 + 0.85 * b)})`;
      tc.fillRect(r + hx - px / 2, r + hy - px / 2, px, px);
      g.drawImage(this.trail, -r, -r);
    }
    // The punched loop: a tick at in and at out, and the stretch lit softly.
    if (reg) {
      const li = Math.max(0, Math.min(1, reg.in));
      const lo = Math.max(li, Math.min(1, reg.out));
      tube(li, lo, s * 0.024, (n, a) => `rgba(160, 90, 214, ${String(0.14 * n * a)})`);
      for (const t of [li, lo]) {
        const [x, y] = at(t);
        const a = m(t) * turns * 2 * Math.PI;
        const dx = Math.cos(a) * s * 0.022;
        const dy = Math.sin(a) * s * 0.022;
        g.beginPath();
        g.moveTo(x - dx, y - dy);
        g.lineTo(x + dx, y + dy);
        g.lineWidth = Math.max(1, s * 0.006);
        g.strokeStyle = '#e8dcef';
        g.stroke();
      }
    }
    // The start: a notch at the mouth of the groove.
    const [sx, sy] = at(0);
    g.beginPath();
    g.arc(sx, sy, s * 0.013, 0, 2 * Math.PI);
    g.fillStyle = '#8a7a96';
    g.fill();
    // The stylus: a pixel on the groove, as bright as the sound is loud.
    const [hx, hy] = at(p);
    const b = brightness(gr.level);
    const px = Math.max(2, s * 0.008);
    g.fillStyle = `rgba(255, 255, 255, ${String(0.2 + 0.8 * b)})`;
    g.fillRect(hx - px / 2, hy - px / 2, px, px);
  }
}
