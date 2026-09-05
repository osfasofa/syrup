// The metronome: the page's one tempo, made audible and visible. It runs
// off the same beat as everything else — the TempoStore's bpm and meter,
// bar 1 beat 1 at the cassette's origin — and it plays like a tape: a tone
// printed at TAPE_BPM, played back at whatever speed the beat is going.
// Slower is lower; that is the idiom, and the metronome keeps it. Two ways
// of keeping time:
//
//   following  the cassette rolls: the beat is wherever the head is on the
//              tape's grid, at the tape's own speed — spin-up, brake and
//              all. A slowed tape ticks slower and sings lower.
//   on its own the cassette stands still: the beat runs in real time at the
//              page's bpm through a motor of its own — it pulls toward the
//              rate rather than jumping, so a stop droops and comes back,
//              and a new bpm glides.
//
// The clock is beats(t) with a first-order motor: rate approaches its
// target as e^(−dt/τ), and beats is that integrated. The scheduler walks
// beat indices (k from the origin; k mod meter.beats = 0 is a downbeat)
// and asks a sink to sound each one a little ahead of time, so the tone
// lands on the audio clock and not on whichever frame happened to be
// drawn. Pure: no DOM, no audio here — the pane brings both.
import type { Meter, Tempo } from './tempo';

export interface BeatPosition {
  /** 1-based; bars before the origin count down through 0, -1, … */
  bar: number;
  /** 1-based within the bar. */
  beat: number;
  /** 0…1 through the current beat. */
  phase: number;
}

/** Bar, beat and phase from a continuous beat count (positionAt, on beats not frames). */
export function positionOfBeats(beats: number, meter: Meter): BeatPosition {
  const whole = Math.floor(beats);
  const bar = Math.floor(whole / meter.beats);
  const beat = whole - bar * meter.beats;
  return { bar: bar + 1, beat: beat + 1, phase: beats - whole };
}

/** Is beat `k` (counted from the origin) the first of its bar? */
export function isDownbeat(k: number, meter: Meter): boolean {
  const n = meter.beats;
  return ((k % n) + n) % n === 0;
}

/** The tempo the metronome's tape was printed at: here the tone is its own pitch. */
export const TAPE_BPM = 90;
/** How long the printed tone lasts at TAPE_BPM — a "doo", not a click. */
export const TONE_SECS = 0.16;
/** The motor's pull, on its own: seconds to close most of the gap to the rate. */
export const MOTOR_TAU = 0.22;

/** A beat count that moves at a rate: the line the metronome walks, with a motor. */
export class BeatClock {
  private t0 = 0;
  private b0 = 0;
  /** The rate at t0. */
  private r0: number;
  /** The rate the motor pulls toward. Following, r0 === target: the tape's own. */
  private target: number;
  private locked = false;

  constructor(bpm: number, at = 0, private readonly tau = MOTOR_TAU) {
    this.r0 = bpm / 60;
    this.target = this.r0;
    this.t0 = at;
  }

  /** True while the tape's head is what says where the beat is. */
  get following(): boolean {
    return this.locked;
  }

  /** Beats per second at `t` (zero or negative when a followed tape does that).
   *  The motor's curve begins at the anchor; before it, the anchor's rate. */
  rateAt(t: number): number {
    if (this.r0 === this.target || t <= this.t0) return this.r0;
    return this.target + (this.r0 - this.target) * Math.exp(-(t - this.t0) / this.tau);
  }

  beatsAt(t: number): number {
    const dt = t - this.t0;
    if (this.r0 === this.target || dt <= 0) return this.b0 + dt * this.r0;
    return this.b0 + this.target * dt + (this.r0 - this.target) * this.tau * (1 - Math.exp(-dt / this.tau));
  }

  /** The tape says: at `at`, the head is `beats` from the origin, moving at `rate` beats/s. */
  follow(beats: number, rate: number, at: number): void {
    this.t0 = at;
    this.b0 = beats;
    this.r0 = rate;
    this.target = rate;
    this.locked = true;
  }

  /** No tape to follow: keep the phase and the rate, and pull toward `bpm` from `at`. */
  release(bpm: number, at: number): void {
    this.anchor(at);
    this.target = bpm / 60;
    this.locked = false;
  }

  /** A new bpm. On its own the motor glides to it; following, the tape's next
   *  word sets everything, so nothing to do. */
  setBpm(bpm: number, at: number): void {
    if (this.locked) return;
    this.anchor(at);
    this.target = bpm / 60;
  }

  /** Bar 1, beat 1 is now (on its own only — following, the origin is the tape's). */
  restart(at: number): void {
    if (this.locked) return;
    this.anchor(at);
    this.b0 = 0;
  }

  /**
   * When beat `k` falls: Infinity when the clock will never get there. The
   * straight case is one division; the motor's curve is bisected, since
   * beats(t) is monotonic wherever the rate stays positive.
   */
  timeOfBeat(k: number): number {
    if (this.r0 === this.target) {
      if (this.target <= 0) return Infinity;
      return this.t0 + (k - this.b0) / this.target;
    }
    // Behind the anchor the line is straight at the anchor's rate (a beat
    // within the grace window, at most).
    if (k <= this.b0) return this.r0 > 0 ? this.t0 + (k - this.b0) / this.r0 : this.t0;
    if (this.target <= 0 && this.r0 <= 0) return Infinity;
    // Bracket: beats climbs through k somewhere in [lo, hi].
    let lo = this.t0;
    let hi = this.t0 + 0.25;
    let n = 0;
    while (this.beatsAt(hi) < k) {
      hi = this.t0 + (hi - this.t0) * 2;
      if (++n > 40) return Infinity;
    }
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2;
      if (this.beatsAt(mid) < k) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  private anchor(at: number): void {
    const b = this.beatsAt(at);
    const r = this.rateAt(at);
    this.b0 = b;
    this.r0 = r;
    this.t0 = at;
  }
}

/** What sounds a beat: when (on the clock's time base), whether it is a
 *  downbeat, and the tape speed the tone plays at — at its start and at its
 *  end, so a tone struck during a spin-up or a brake bends with it. */
export interface TickSink {
  tick(at: number, accent: boolean, speed: number, speedEnd: number): void;
  /** Forget every tone not yet sounded — the clock jumped. */
  hush(): void;
}

/** A beat that just went by, for the display. */
export interface LastTick {
  k: number;
  at: number;
  accent: boolean;
  speed: number;
}

/** How late a beat may be and still sound: a frame's stall should not swallow it. */
export const LATE_GRACE = 0.03;
/** The most tones one pass will schedule; a runaway horizon stays a runaway, not a hang. */
const MAX_PER_PASS = 64;
/** Below this speed the tone is not struck: a tape barely moving would
 *  give a seconds-long subsonic smear, not a doo. Struck above it, a tone
 *  still bends with the spin-up or the brake it lands in. */
export const SPEED_MIN = 0.15;

export class Metronome {
  readonly clock: BeatClock;
  meter: Meter;
  private bpm: number;
  private running = false;
  /** Sound the downbeat higher. */
  accent = true;
  /** The beat index next to schedule; null when nothing is pending. */
  private next: number | null = null;
  lastTick: LastTick | null = null;

  constructor(tempo: Tempo, private readonly sink: TickSink, at = 0) {
    this.bpm = tempo.bpm;
    this.meter = tempo.meter;
    this.clock = new BeatClock(tempo.bpm, at);
  }

  get on(): boolean {
    return this.running;
  }

  /** Turn the tone on or off. Off forgets whatever was pending. */
  set(on: boolean): void {
    if (this.running === on) return;
    this.running = on;
    if (!on) {
      this.sink.hush();
      this.next = null;
    }
  }

  setTempo(t: Tempo, at: number): void {
    this.bpm = t.bpm;
    this.meter = t.meter;
    this.clock.setBpm(t.bpm, at);
  }

  /** The tape's head, each frame while it rolls. */
  follow(beats: number, rate: number, at: number): void {
    this.clock.follow(beats, rate, at);
  }

  /** The tape stopped (or was never rolling): on our own from here. */
  release(at: number): void {
    if (this.clock.following) this.clock.release(this.bpm, at);
  }

  position(at: number): BeatPosition {
    return positionOfBeats(this.clock.beatsAt(at), this.meter);
  }

  /** The tape speed the tone plays at: 1 at TAPE_BPM, at 1× — slower is lower. */
  speedAt(at: number): number {
    return this.clock.rateAt(at) / (TAPE_BPM / 60);
  }

  /**
   * Schedule every tone that falls before `now + ahead`. A beat up to
   * LATE_GRACE gone still sounds (at once); a clock that jumped — a seek,
   * a rewind, a stall longer than the horizon — drops what was pending and
   * starts again from the beat under the head. Returns how many were sent.
   */
  schedule(now: number, ahead: number): number {
    if (!this.running) return 0;
    const c = this.clock;
    if (!(c.rateAt(now) > 0)) {
      // Standing still, or a tape winding backwards: no beat to keep.
      if (this.next !== null) this.sink.hush();
      this.next = null;
      return 0;
    }
    const k0 = Math.ceil(c.beatsAt(now - LATE_GRACE));
    const horizon = Math.ceil(c.beatsAt(now + ahead)) + 1;
    if (this.next === null || this.next < k0 || this.next > horizon) {
      // A jump backwards left tones pending in the future that no longer
      // belong; a jump forwards (or a long stall) merely lost some beats.
      if (this.next !== null && this.next > horizon) this.sink.hush();
      this.next = k0;
    }
    let sent = 0;
    let k: number = this.next;
    while (sent < MAX_PER_PASS) {
      const at = c.timeOfBeat(k);
      if (at > now + ahead) break;
      const when = Math.max(at, now);
      const speed = this.speedAt(when);
      if (speed >= SPEED_MIN) {
        const accent = this.accent && isDownbeat(k, this.meter);
        const speedEnd = this.speedAt(when + TONE_SECS / speed);
        this.sink.tick(when, accent, speed, Math.max(SPEED_MIN, speedEnd));
        this.lastTick = { k, at: when, accent, speed };
      }
      k += 1;
      sent += 1;
    }
    this.next = k;
    return sent;
  }
}
