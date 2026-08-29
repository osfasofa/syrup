// The factory bank: original loops, rendered here rather than committed.
//
// Everything in the bank is synthesised by this file from a fixed seed, so the
// repo carries a few kilobytes of code instead of megabytes of audio, every
// build renders byte-identical files, and there is no question of whose
// samples these are — they are nobody's, which is the platform's rule for
// factory content. Four bars at 90 BPM: slowed 45→33 that is 66.7 BPM, the
// heart of the idiom.
//
//   node scripts/bank.mjs            -> public/bank/*.wav + public/bank/bank.json
//
// Mono 16-bit at 44.1 kHz; the deck's print path decodes and upmixes, and the
// browser resamples to whatever rate the tape runs at.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const BPM = 90;
const BARS = 4;
const BEAT = 60 / BPM;
const LEN = Math.round(SR * BEAT * 4 * BARS);
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/bank');

// ---------------------------------------------------------------- tiny toolkit

let seed = 0x5eed;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 0x100000000;
};
const buf = () => new Float32Array(LEN);
const secs = (b) => b * BEAT; // beats -> seconds
const at = (b) => Math.round(secs(b) * SR); // beats -> frame
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const clamp = (x) => Math.max(-1, Math.min(1, x));
const mix = (dst, src, g = 1) => {
  for (let i = 0; i < LEN; i += 1) dst[i] += src[i] * g;
};
/** One-pole lowpass over a whole buffer. */
function lp(x, hz) {
  const y = buf();
  const a = 1 - Math.exp((-2 * Math.PI * hz) / SR);
  let s = 0;
  for (let i = 0; i < LEN; i += 1) {
    s += a * (x[i] - s);
    y[i] = s;
  }
  return y;
}
function normalize(x, peak = 0.89) {
  let m = 0;
  for (let i = 0; i < LEN; i += 1) m = Math.max(m, Math.abs(x[i]));
  const g = m > 0 ? peak / m : 1;
  for (let i = 0; i < LEN; i += 1) x[i] = clamp(x[i] * g);
  return x;
}
/** Soft tape-ish saturation. */
function sat(x, drive = 1.6) {
  for (let i = 0; i < LEN; i += 1) x[i] = Math.tanh(x[i] * drive) / Math.tanh(drive);
  return x;
}

// ---------------------------------------------------------------- voices

function kick(dst, beat, gain = 1) {
  const f0 = at(beat);
  for (let i = 0; i < SR * 0.45 && f0 + i < LEN; i += 1) {
    const t = i / SR;
    const f = 42 + 90 * Math.exp(-t * 28);
    const env = Math.exp(-t * 7);
    dst[f0 + i] += Math.sin(2 * Math.PI * f * t + 1.2) * env * gain;
  }
}
function sub808(dst, beat, note, lenBeats, gain = 1) {
  const f0 = at(beat);
  const n = Math.min(LEN - f0, at(lenBeats));
  const f = midi(note);
  for (let i = 0; i < n; i += 1) {
    const t = i / SR;
    const env = Math.min(1, t * 200) * Math.exp(-t * 1.2) * (1 - Math.max(0, (i - (n - 800)) / 800));
    const glide = f * (1 + 0.6 * Math.exp(-t * 40));
    dst[f0 + i] += Math.tanh(Math.sin(2 * Math.PI * glide * t) * 1.8) * env * gain;
  }
}
function snare(dst, beat, gain = 1) {
  const f0 = at(beat);
  for (let i = 0; i < SR * 0.22 && f0 + i < LEN; i += 1) {
    const t = i / SR;
    const noise = (rnd() * 2 - 1) * Math.exp(-t * 22);
    const body = Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 30);
    dst[f0 + i] += (noise * 0.6 + body * 0.5) * gain;
  }
}
function hat(dst, beat, open = false, gain = 1) {
  const f0 = at(beat);
  const dec = open ? 5 : 40;
  let hp = 0;
  for (let i = 0; i < SR * (open ? 0.35 : 0.06) && f0 + i < LEN; i += 1) {
    const t = i / SR;
    const w = rnd() * 2 - 1;
    hp = 0.92 * (hp + w) - 0.92 * (hp);
    dst[f0 + i] += (w - hp * 0.5) * Math.exp(-t * dec) * 0.35 * gain;
  }
}
function keysChord(dst, beat, notes, lenBeats, gain = 1) {
  const f0 = at(beat);
  const n = Math.min(LEN - f0, at(lenBeats));
  for (const note of notes) {
    const f = midi(note);
    const det = 1 + (rnd() - 0.5) * 0.002;
    for (let i = 0; i < n; i += 1) {
      const t = i / SR;
      const env = Math.min(1, t * 120) * Math.exp(-t * 0.9) * (1 - Math.max(0, (i - (n - 1500)) / 1500));
      // Two-operator FM: a soft electric-piano bell.
      const m = Math.sin(2 * Math.PI * f * 7 * t) * 0.35 * Math.exp(-t * 3);
      dst[f0 + i] += Math.sin(2 * Math.PI * f * det * t + m) * env * gain * 0.28;
    }
  }
}
function pad(dst, beat, notes, lenBeats, gain = 1) {
  const f0 = at(beat);
  const n = Math.min(LEN - f0, at(lenBeats));
  const v = buf();
  for (const note of notes) {
    const f = midi(note);
    for (const det of [-0.006, 0, 0.007]) {
      let ph = rnd();
      for (let i = 0; i < n; i += 1) {
        ph += (f * (1 + det)) / SR;
        const saw = 2 * (ph - Math.floor(ph)) - 1;
        const env = Math.min(1, i / (SR * 0.6)) * (1 - Math.max(0, (i - (n - SR * 0.5)) / (SR * 0.5)));
        v[f0 + i] += saw * env * 0.12;
      }
    }
  }
  mix(dst, lp(v, 900), gain);
}
function pluck(dst, beat, note, lenBeats, gain = 1) {
  // Karplus–Strong-ish: a decaying noise loop.
  const f0 = at(beat);
  const n = Math.min(LEN - f0, at(lenBeats));
  const period = Math.round(SR / midi(note));
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i += 1) ring[i] = rnd() * 2 - 1;
  let prev = 0;
  for (let i = 0; i < n; i += 1) {
    const k = i % period;
    const y = 0.5 * (ring[k] + prev) * 0.996;
    prev = ring[k];
    ring[k] = y;
    dst[f0 + i] += y * gain * 0.6;
  }
}

// ---------------------------------------------------------------- the records

const PROG = [
  [57, 60, 64, 67], // Am7
  [53, 57, 60, 64], // Fmaj7
  [55, 59, 62, 65], // G7
  [52, 55, 59, 62], // Em7
];
const ROOTS = [45, 41, 43, 40]; // A F G E, an octave under

function drumsBoomBap() {
  const d = buf();
  for (let bar = 0; bar < BARS; bar += 1) {
    const b = bar * 4;
    kick(d, b + 0);
    kick(d, b + 1.75, 0.8);
    kick(d, b + 2.5, 0.9);
    snare(d, b + 1);
    snare(d, b + 3);
    if (bar === 3) snare(d, b + 3.75, 0.5);
    for (let e = 0; e < 8; e += 1) hat(d, b + e * 0.5, false, e % 2 ? 0.7 : 1);
    hat(d, b + 3.5, true, 0.8);
  }
  return normalize(sat(d, 1.4));
}
function drumsHalfTime() {
  const d = buf();
  for (let bar = 0; bar < BARS; bar += 1) {
    const b = bar * 4;
    kick(d, b + 0);
    kick(d, b + 2.75, 0.85);
    snare(d, b + 2);
    for (let e = 0; e < 16; e += 1) {
      const roll = bar % 2 === 1 && e >= 12;
      hat(d, b + e * 0.25, false, roll ? 0.9 : e % 4 === 0 ? 1 : e % 2 ? 0.35 : 0.6);
    }
  }
  return normalize(sat(d, 1.3));
}
function bass() {
  const d = buf();
  for (let bar = 0; bar < BARS; bar += 1) {
    const b = bar * 4;
    const r = ROOTS[bar];
    sub808(d, b + 0, r, 1.5);
    sub808(d, b + 1.75, r, 0.75, 0.8);
    sub808(d, b + 2.5, r + (bar % 2 ? 3 : 0), 1.5, 0.9);
  }
  return normalize(d, 0.85);
}
function keys() {
  const d = buf();
  for (let bar = 0; bar < BARS; bar += 1) {
    const b = bar * 4;
    keysChord(d, b + 0, PROG[bar], 2.5);
    keysChord(d, b + 2.5, PROG[bar].map((n) => n + 12), 1.5, 0.7);
  }
  return normalize(lp(d, 4200));
}
function padStrings() {
  const d = buf();
  for (let bar = 0; bar < BARS; bar += 1) pad(d, bar * 4, PROG[bar].map((n) => n + 12), 4);
  return normalize(d);
}
function melody() {
  const d = buf();
  const line = [76, 79, 81, 79, 76, 74, 72, 74, 69, 72, 74, 76, 72, 71, 69, 67];
  for (let i = 0; i < line.length; i += 1) pluck(d, i, line[i], 1, i % 4 === 0 ? 1 : 0.7);
  return normalize(lp(d, 5000));
}
function fullBeat() {
  const d = buf();
  mix(d, drumsBoomBap(), 0.9);
  mix(d, bass(), 0.8);
  mix(d, keys(), 0.55);
  mix(d, melody(), 0.3);
  return normalize(sat(d, 1.5));
}

const RECORDS = [
  ['boom-bap-drums', 'boom bap drums', drumsBoomBap],
  ['half-time-drums', 'half-time drums', drumsHalfTime],
  ['sub-bass', 'sub bass', bass],
  ['electric-keys', 'electric keys', keys],
  ['string-pad', 'string pad', padStrings],
  ['plucked-lead', 'plucked lead', melody],
  ['the-whole-beat', 'the whole beat', fullBeat],
];

// ---------------------------------------------------------------- write

function wav(samples) {
  const bytes = Buffer.alloc(44 + samples.length * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + samples.length * 2, 4);
  bytes.write('WAVE', 8);
  bytes.write('fmt ', 12);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(SR, 24);
  bytes.writeUInt32LE(SR * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i += 1) bytes.writeInt16LE(Math.round(clamp(samples[i]) * 32767), 44 + i * 2);
  return bytes;
}

mkdirSync(out, { recursive: true });
const manifest = [];
for (const [id, name, render] of RECORDS) {
  seed = 0x5eed ^ id.length; // per-record, fixed
  const samples = render();
  writeFileSync(path.join(out, `${id}.wav`), wav(samples));
  manifest.push({ id, name, file: `/bank/${id}.wav`, bpm: BPM, bars: BARS, seconds: LEN / SR });
}
writeFileSync(path.join(out, 'bank.json'), JSON.stringify({ bpm: BPM, bars: BARS, records: manifest }, null, 2));
console.log(`bank: ${manifest.length} records, ${(LEN / SR).toFixed(1)} s each, at ${out}`);
