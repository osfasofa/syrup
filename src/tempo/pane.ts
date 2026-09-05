// The metronome card: the page's beat as lamps and a tone. See
// metronome.ts for the clock; this file is the hands and the ears — the
// buttons, the pulse strip, and the tone the sink puts on the audio clock,
// played back at the beat's tape speed so slower is lower. The tone goes to
// the speakers only: the cassette records the mix and the inputs, and this
// is neither, so a take never carries it.
import { beatFrames, clampBpm, TapTempo, type Tempo, type TempoStore } from './tempo';
import { Metronome, TONE_SECS, type BeatPosition, type TickSink } from './metronome';

export interface MetronomeHost {
  resume(): void;
  /** The cassette's head, if a tape is on the deck: where it is and how fast
   *  it moves — spin-up, brake and all; 0 at rest, negative winding back. */
  tape(): { pos: number; speed: number; sampleRate: number } | null;
}

export type Level = 'soft' | 'mid' | 'loud';
const GAINS: Record<Level, number> = { soft: 0.14, mid: 0.32, loud: 0.65 };

interface Prefs {
  tick: boolean;
  accent: boolean;
  level: Level;
}
const PREFS_KEY = 'syrup.metronome.v1';
const DEFAULT_PREFS: Prefs = { tick: false, accent: true, level: 'mid' };

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<Prefs>;
    return {
      tick: p.tick === true,
      accent: p.accent !== false,
      level: p.level === 'soft' || p.level === 'loud' ? p.level : 'mid',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}
function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* fine */
  }
}

/** How far ahead tones are put on the audio clock: a frame or two when the
 *  page is watched; a whole second when it is a background tab and the
 *  browser lets a timer run about once a second. */
const AHEAD_SHOWN = 0.12;
const AHEAD_HIDDEN = 1.6;
/** A tape faster than this is a wind, not a play: nothing to keep. */
const SPEED_FOLLOW_MAX = 2;
/** Slower than this the tape is at rest, whatever the motor says. */
const SPEED_FOLLOW_MIN = 0.002;

/** The tone: a "doo" printed once per sample rate at TAPE_BPM, put on the
 *  audio clock a little ahead and played at the beat's tape speed — the
 *  rate bends the pitch, and a tone struck mid-brake bends with it. Two of
 *  them: the downbeat sings a fifth higher. */
class Voice implements TickSink {
  private readonly out: GainNode;
  private live = new Set<AudioBufferSourceNode>();
  private buffers: { sr: number; beat: AudioBuffer; accent: AudioBuffer } | null = null;
  /** Metronome time (seconds, the page's clock) → audio clock: set by the pane each pass. */
  offset = 0;

  constructor(private readonly ctx: AudioContext) {
    this.out = ctx.createGain();
    this.out.gain.value = GAINS.mid;
    this.out.connect(ctx.destination);
  }

  set gain(v: number) {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.01);
  }

  tick(at: number, accent: boolean, speed: number, speedEnd: number): void {
    const b = this.bank();
    const src = this.ctx.createBufferSource();
    src.buffer = accent ? b.accent : b.beat;
    src.connect(this.out);
    src.onended = () => this.live.delete(src);
    this.live.add(src);
    const start = Math.max(this.ctx.currentTime, at + this.offset);
    src.playbackRate.setValueAtTime(speed, start);
    src.playbackRate.linearRampToValueAtTime(speedEnd, start + TONE_SECS / speed);
    src.start(start);
  }

  hush(): void {
    for (const s of this.live) {
      try {
        s.stop();
      } catch {
        /* already done */
      }
    }
    this.live.clear();
  }

  private bank(): { beat: AudioBuffer; accent: AudioBuffer } {
    const sr = this.ctx.sampleRate;
    if (this.buffers && this.buffers.sr === sr) return this.buffers;
    this.buffers = { sr, beat: doo(this.ctx, 330, 0.8), accent: doo(this.ctx, 495, 1) };
    return this.buffers;
  }
}

/** A "doo": a round tone at `hz` — a little of its second partial for the
 *  consonant — that opens in a few milliseconds and dies away over the
 *  printed length. Printed at 1×; the deck's speed does the rest. */
function doo(ctx: AudioContext, hz: number, level: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const n = Math.round(sr * TONE_SECS);
  const buf = ctx.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  const attack = 0.006;
  const tail = TONE_SECS * 0.42;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const open = Math.min(1, t / attack);
    const fall = Math.exp(-t / tail) * (1 - t / TONE_SECS);
    const w = 2 * Math.PI * hz * t;
    d[i] = (Math.sin(w) + 0.22 * Math.sin(2 * w) * Math.exp(-t / 0.03)) * open * fall * level;
  }
  return buf;
}

export class MetronomePane {
  readonly metro: Metronome;
  private readonly voice: Voice;
  private prefs: Prefs;
  private readonly pulseEl: HTMLCanvasElement;
  private readonly pulseCx: CanvasRenderingContext2D;
  private readonly statusEl: HTMLElement;
  private readonly barsEl: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly bpmInput: HTMLInputElement;
  private readonly meterEl: HTMLElement;
  private readonly tickBtn: HTMLButtonElement;
  private readonly accentBtn: HTMLButtonElement;
  private readonly levelBtns: HTMLButtonElement[];
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(
    root: HTMLElement,
    private readonly ctx: AudioContext,
    private readonly host: MetronomeHost,
    private readonly tempo: TempoStore,
  ) {
    const q = <T extends HTMLElement>(sel: string): T => {
      const e = root.querySelector<T>(sel);
      if (e === null) throw new Error(`metronome is missing ${sel}`);
      return e;
    };
    this.pulseEl = q<HTMLCanvasElement>('.pulse');
    const cx = this.pulseEl.getContext('2d');
    if (!cx) throw new Error('metronome: no 2d context');
    this.pulseCx = cx;
    this.statusEl = q('.status');
    this.barsEl = q('.bars');
    this.counterEl = q('.counter');
    this.bpmInput = q<HTMLInputElement>('.bpm');
    this.meterEl = q('.meter-sig');
    this.tickBtn = q<HTMLButtonElement>('.tick');
    this.accentBtn = q<HTMLButtonElement>('.accent');
    this.levelBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-level]'));

    this.prefs = loadPrefs();
    this.voice = new Voice(ctx);
    this.voice.gain = GAINS[this.prefs.level];
    this.metro = new Metronome(tempo.get(), this.voice, this.now());
    this.metro.accent = this.prefs.accent;
    this.metro.set(this.prefs.tick);

    // The tone, the accent, the level.
    this.tickBtn.addEventListener('click', () => {
      host.resume();
      this.setTick(!this.metro.on);
    });
    this.accentBtn.addEventListener('click', () => {
      this.prefs = { ...this.prefs, accent: !this.prefs.accent };
      this.metro.accent = this.prefs.accent;
      savePrefs(this.prefs);
      this.paintButtons();
    });
    for (const b of this.levelBtns) {
      b.addEventListener('click', () => {
        const level = b.dataset['level'] as Level;
        this.prefs = { ...this.prefs, level };
        this.voice.gain = GAINS[level];
        savePrefs(this.prefs);
        this.paintButtons();
      });
    }

    // The tempo: the page's own, the same store the cassette shows — a
    // change here is a change there. Bar 1 by hand: following the tape it
    // is the origin (the head, as the cassette's own button does); on our
    // own it is simply now.
    this.bpmInput.value = String(tempo.get().bpm);
    this.bpmInput.addEventListener('change', () => tempo.set({ bpm: clampBpm(Number(this.bpmInput.value)) }));
    q<HTMLButtonElement>('.bpm-down').addEventListener('click', () => tempo.set({ bpm: tempo.get().bpm - 1 }));
    q<HTMLButtonElement>('.bpm-up').addEventListener('click', () => tempo.set({ bpm: tempo.get().bpm + 1 }));
    const tapper = new TapTempo();
    q<HTMLButtonElement>('.bpm-tap').addEventListener('click', () => {
      const bpm = tapper.tap();
      if (bpm !== null) tempo.set({ bpm });
    });
    q<HTMLButtonElement>('.bar-one').addEventListener('click', () => {
      const tape = this.host.tape();
      if (this.metro.clock.following && tape) tempo.set({ origin: tape.pos });
      else this.metro.clock.restart(this.now());
      this.voice.hush();
    });
    tempo.onChange((t) => this.onTempo(t));
    this.onTempo(tempo.get());
    this.paintButtons();

    // Tones are put on the audio clock from a timer as well as the frame:
    // a background tab stops drawing but the beat goes on.
    this.timer = setInterval(() => this.schedule(), 40);
  }

  get on(): boolean {
    return this.metro.on;
  }

  setTick(on: boolean): void {
    this.metro.set(on);
    this.prefs = { ...this.prefs, tick: on };
    savePrefs(this.prefs);
    this.paintButtons();
  }

  /** Where the beat is, for the ticklers and the probe. */
  position(): BeatPosition {
    return this.metro.position(this.now());
  }

  get following(): boolean {
    return this.metro.clock.following;
  }

  /** One line for a tickler. */
  get tickerText(): string {
    const p = this.position();
    return `${this.metro.on ? 'doo' : 'quiet'} · ${String(p.bar)}.${String(p.beat)}`;
  }

  /** Metronome time: the page's clock in seconds — it runs before the first
   *  gesture wakes the audio, so the lamps swing from boot. */
  private now(): number {
    return performance.now() / 1000;
  }

  private onTempo(t: Tempo): void {
    this.metro.setTempo(t, this.now());
    this.bpmInput.value = String(t.bpm);
    this.meterEl.textContent = `${String(t.meter.beats)}/${String(t.meter.unit)}`;
    this.counterEl.textContent = `${String(t.bpm)} bpm`;
  }

  private paintButtons(): void {
    this.tickBtn.classList.toggle('on', this.metro.on);
    this.tickBtn.textContent = this.metro.on ? 'doo' : 'quiet';
    this.accentBtn.classList.toggle('on', this.prefs.accent);
    for (const b of this.levelBtns) b.classList.toggle('on', b.dataset['level'] === this.prefs.level);
  }

  /** Follow the tape while it moves forward at a playing speed — through its
   *  spin-up and its brake, so the tone droops with a stop; otherwise run
   *  on our own. */
  private track(now: number): void {
    const tape = this.host.tape();
    const t = this.tempo.get();
    if (tape && tape.speed >= SPEED_FOLLOW_MIN && tape.speed <= SPEED_FOLLOW_MAX) {
      const beats = (tape.pos - t.origin) / beatFrames(t, tape.sampleRate);
      this.metro.follow(beats, (t.bpm / 60) * tape.speed, now);
    } else {
      this.metro.release(now);
    }
  }

  private schedule(): void {
    if (this.ctx.state !== 'running') return;
    const now = this.now();
    this.voice.offset = this.ctx.currentTime - now;
    this.metro.schedule(now, document.hidden ? AHEAD_HIDDEN : AHEAD_SHOWN);
  }

  frame(): void {
    const now = this.now();
    this.track(now);
    this.schedule();
    const t = this.tempo.get();
    const p = this.metro.position(now);
    this.barsEl.textContent = `${String(p.bar)}.${String(p.beat)}`;
    const way = this.metro.clock.following ? 'with the tape' : 'on its own';
    const rate = this.metro.clock.rateAt(now) * 60;
    const shown = Math.abs(rate - t.bpm) > 0.05 ? `${rate.toFixed(1)} bpm` : `${String(t.bpm)} bpm`;
    const speed = this.metro.speedAt(now);
    const pitch = Math.abs(speed - 1) > 0.005 ? ` · ${speed.toFixed(2)}× ${speed < 1 ? 'lower' : 'higher'}` : '';
    this.statusEl.textContent = `${way} · ${shown} · ${String(t.meter.beats)}/${String(t.meter.unit)}${pitch}${this.metro.on ? '' : ' · quiet'}`;
    this.draw(p, t.meter.beats);
  }

  /** The pulse: one lamp per beat of the bar, the current one lit and dying
   *  through the beat; the downbeat's lamp purple; a bar of light sweeping
   *  underneath, once per bar. */
  private draw(p: BeatPosition, beats: number): void {
    const c = this.pulseEl;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = this.pulseCx;
    g.clearRect(0, 0, w, h);
    const n = Math.max(1, beats);
    const pad = 10 * dpr;
    const lane = (w - pad * 2) / n;
    const r = Math.max(3 * dpr, Math.min(lane * 0.32, (h - 16 * dpr) * 0.36));
    const cy = (h - 6 * dpr) / 2;
    const glow = Math.max(0, 1 - p.phase) ** 1.6;
    for (let i = 0; i < n; i++) {
      const cx = pad + lane * (i + 0.5);
      const lit = i === p.beat - 1;
      const down = i === 0;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fillStyle = down ? '#2a1f33' : '#1d1524';
      g.fill();
      g.lineWidth = 1 * dpr;
      g.strokeStyle = down ? '#a05ad6' : '#39323f';
      g.stroke();
      if (lit) {
        g.beginPath();
        g.arc(cx, cy, r * (0.55 + 0.45 * glow), 0, Math.PI * 2);
        g.fillStyle = down ? `rgba(160, 90, 214, ${String(0.35 + 0.65 * glow)})` : `rgba(232, 220, 239, ${String(0.3 + 0.7 * glow)})`;
        g.fill();
      }
    }
    // The bar's sweep: how far through the bar, left to right.
    const through = ((p.beat - 1 + p.phase) / n) * (w - pad * 2);
    g.fillStyle = '#2b1f33';
    g.fillRect(pad, h - 4 * dpr, w - pad * 2, 2 * dpr);
    g.fillStyle = this.metro.on ? '#e8dcef' : '#8a7a96';
    g.fillRect(pad, h - 4 * dpr, Math.max(0, through), 2 * dpr);
  }

  /** For a harness that tears the page down; the app never does. */
  dispose(): void {
    clearInterval(this.timer);
    this.voice.hush();
  }
}
