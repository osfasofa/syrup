// The crossfader's arithmetic. Pure and headless: no DOM, no Web Audio, so
// tests/node/xfade.test.mjs can hold it to numbers.
//
// Position 0 is all A, 1 is all B. Equal-power law: the two gains are the
// cosine and sine of a quarter turn, so their powers sum to one at every
// position and the middle is not a hole. Hamster reverses the fader — Screw
// ran his that way, so a stab is the inward stroke. A cut is a momentary
// override to one end; the fader position underneath it is untouched, and
// letting go returns exactly there.

export interface FaderState {
  /** Where the fader is, 0 (A) … 1 (B). */
  position: number;
  /** Reversed fader: the physical position reads as 1 − position. */
  hamster: boolean;
  /** A held cut, or null. */
  cut: 'a' | 'b' | null;
}

export interface Gains {
  a: number;
  b: number;
}

/** The effective position after hamster and any held cut. */
export function effective(s: FaderState): number {
  if (s.cut === 'a') return 0;
  if (s.cut === 'b') return 1;
  const p = Math.min(1, Math.max(0, s.position));
  return s.hamster ? 1 - p : p;
}

export function gains(s: FaderState): Gains {
  const x = effective(s) * (Math.PI / 2);
  return { a: Math.cos(x), b: Math.sin(x) };
}
