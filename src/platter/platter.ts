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

export class Platter {
  readonly state: PlatterState = { omega: 0, target: 1, on: false, held: false };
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
    if (!cx) throw new Error('no 2d context');
    this.cx = cx;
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

    // Grooves: faint rings, so rotation reads even at speed.
    g.strokeStyle = '#1f1724';
    g.lineWidth = Math.max(1, s * 0.004);
    for (let i = 0; i < 7; i += 1) {
      g.beginPath();
      g.arc(0, 0, r * (0.42 + i * 0.08), 0, 2 * Math.PI);
      g.stroke();
    }
    // A strobe of dots at the rim: the turntable's own speed check.
    g.fillStyle = '#3a2a44';
    for (let i = 0; i < 36; i += 1) {
      const a = (i / 36) * 2 * Math.PI;
      g.beginPath();
      g.arc(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93, s * 0.007, 0, 2 * Math.PI);
      g.fill();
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
}
