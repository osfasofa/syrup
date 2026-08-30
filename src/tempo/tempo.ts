// Tempo: beats and bars laid over the tape. The cassette records at 1×, so
// a beat is a fixed number of tape frames from an origin (bar 1, beat 1),
// and a bar is `meter.beats` of them. Every strip that shows tape can draw
// the grid from this, and every hand that sets a point on tape can snap to
// it. 4/4 is the default; the meter is a field so other signatures are a
// UI away, not a model away.
export interface Meter {
  /** Beats per bar. */
  beats: number;
  /** The note that gets the beat (4 = quarter). */
  unit: number;
}

export interface Tempo {
  bpm: number;
  meter: Meter;
  /** The tape frame of bar 1, beat 1. */
  origin: number;
}

export const BPM_MIN = 40;
export const BPM_MAX = 220;

export const DEFAULT_TEMPO: Tempo = { bpm: 90, meter: { beats: 4, unit: 4 }, origin: 0 };

/** Frames per beat at `sr`. A quarter-note beat at 90 bpm and 48 kHz is 32 000. */
export function beatFrames(t: Tempo, sr: number): number {
  return ((sr * 60) / t.bpm) * (4 / t.meter.unit);
}

export function barFrames(t: Tempo, sr: number): number {
  return beatFrames(t, sr) * t.meter.beats;
}

export interface Position {
  /** 1-based; bars before the origin count down through 0, -1, … */
  bar: number;
  /** 1-based within the bar. */
  beat: number;
  /** 0…1 through the current beat. */
  phase: number;
}

export function positionAt(t: Tempo, frame: number, sr: number): Position {
  const bf = beatFrames(t, sr);
  const beats = (frame - t.origin) / bf;
  const whole = Math.floor(beats);
  const bar = Math.floor(whole / t.meter.beats);
  const beat = whole - bar * t.meter.beats;
  return { bar: bar + 1, beat: beat + 1, phase: beats - whole };
}

/** "3.2" — bar 3, beat 2. */
export function formatPosition(p: Position): string {
  return `${String(p.bar)}.${String(p.beat)}`;
}

/** The nearest grid frame: beats divided by `div` (1 = beats, 4 = sixteenths). */
export function snapFrame(t: Tempo, frame: number, sr: number, div = 1): number {
  const step = beatFrames(t, sr) / div;
  return Math.round(t.origin + Math.round((frame - t.origin) / step) * step);
}

/** The frame of beat `k` counted from the origin (k may be negative). */
export function beatFrame(t: Tempo, k: number, sr: number): number {
  return t.origin + k * beatFrames(t, sr);
}

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_TEMPO.bpm;
  return Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(bpm * 10) / 10));
}

const KEY = 'syrup.tempo.v1';

/** The one tempo the page runs at, kept per browser, with listeners. */
export class TempoStore {
  private t: Tempo;
  private readonly listeners = new Set<(t: Tempo) => void>();

  constructor(initial: Tempo = loadTempo()) {
    this.t = initial;
  }

  get(): Tempo {
    return this.t;
  }

  set(patch: Partial<Tempo>): void {
    const next: Tempo = { ...this.t, ...patch };
    next.bpm = clampBpm(next.bpm);
    next.origin = Math.max(0, Math.round(next.origin));
    this.t = next;
    saveTempo(next);
    for (const l of this.listeners) l(next);
  }

  onChange(l: (t: Tempo) => void): void {
    this.listeners.add(l);
  }
}

export function loadTempo(): Tempo {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_TEMPO;
    const t = JSON.parse(raw) as Partial<Tempo>;
    return {
      bpm: clampBpm(Number(t.bpm)),
      meter: {
        beats: Math.max(1, Math.min(16, Math.round(Number(t.meter?.beats) || 4))),
        unit: [1, 2, 4, 8, 16].includes(Number(t.meter?.unit)) ? Number(t.meter?.unit) : 4,
      },
      origin: Math.max(0, Math.round(Number(t.origin) || 0)),
    };
  } catch {
    return DEFAULT_TEMPO;
  }
}

function saveTempo(t: Tempo): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    /* fine */
  }
}

/** Tap tempo: the mean gap of the last few taps, forgotten after a pause. */
export class TapTempo {
  private taps: number[] = [];

  /** Returns a bpm once there are two taps, else null. */
  tap(nowMs = performance.now()): number | null {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && nowMs - last > 2000) this.taps = [];
    this.taps.push(nowMs);
    if (this.taps.length > 8) this.taps.shift();
    if (this.taps.length < 2) return null;
    const first = this.taps[0] ?? nowMs;
    const gap = (nowMs - first) / (this.taps.length - 1);
    return clampBpm(60000 / gap);
  }
}
