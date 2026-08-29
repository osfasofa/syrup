// The one crossfader (CHARTER.md §2.2): two deck inputs, one output. The
// decks connect into `a` and `b`; `out` goes to the speakers (and later the
// cassette's input and the reverb send). Gains ramp over a few milliseconds so
// a stab is a click-free cut, not a zipper.
import { gains, type FaderState } from './xfade';

const RAMP_S = 0.004;

export class Crossfader {
  readonly a: GainNode;
  readonly b: GainNode;
  readonly out: GainNode;
  private readonly ctx: AudioContext;
  readonly state: FaderState = { position: 0.5, hamster: false, cut: null };

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.a = ctx.createGain();
    this.b = ctx.createGain();
    this.out = ctx.createGain();
    this.a.connect(this.out);
    this.b.connect(this.out);
    this.apply(true);
  }

  set(position: number): void {
    this.state.position = position;
    this.apply();
  }

  hamster(on: boolean): void {
    this.state.hamster = on;
    this.apply();
  }

  cut(which: 'a' | 'b' | null): void {
    this.state.cut = which;
    this.apply();
  }

  private apply(now = false): void {
    const g = gains(this.state);
    const t = this.ctx.currentTime;
    for (const [node, v] of [
      [this.a, g.a],
      [this.b, g.b],
    ] as const) {
      node.gain.cancelScheduledValues(t);
      if (now) node.gain.setValueAtTime(v, t);
      else {
        node.gain.setValueAtTime(node.gain.value, t);
        node.gain.linearRampToValueAtTime(v, t + RAMP_S);
      }
    }
  }
}
