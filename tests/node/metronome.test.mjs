// The metronome, held to numbers: a clock that walks beats at a rate, keeps
// its phase through play and stop, glides through a bpm change with a motor,
// follows a tape at the tape's speed, and schedules each tone once — at the
// beat's tape speed, so slower is lower.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = await build({
  entryPoints: [path.join(root, 'src/tempo/metronome.ts')],
  bundle: true,
  write: false,
  format: 'esm',
  target: 'es2022',
  logLevel: 'silent',
});
const { BeatClock, Metronome, positionOfBeats, isDownbeat, TAPE_BPM, TONE_SECS, MOTOR_TAU, LATE_GRACE } = await import(
  `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`
);

const FOUR = { beats: 4, unit: 4 };
const T90 = { bpm: 90, meter: FOUR, origin: 0 };
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} vs ${b}`);

/** A sink that remembers every tone. */
function sink() {
  const s = { tones: [], hushed: 0 };
  s.tick = (at, accent, speed, speedEnd) => s.tones.push({ at, accent, speed, speedEnd });
  s.hush = () => (s.hushed += 1);
  return s;
}

test('bar, beat and phase from a beat count; negatives count down through bar 0', () => {
  assert.deepEqual(positionOfBeats(0, FOUR), { bar: 1, beat: 1, phase: 0 });
  assert.deepEqual(positionOfBeats(5.5, FOUR), { bar: 2, beat: 2, phase: 0.5 });
  assert.deepEqual(positionOfBeats(-1, FOUR), { bar: 0, beat: 4, phase: 0 });
  assert.ok(isDownbeat(0, FOUR) && isDownbeat(8, FOUR) && isDownbeat(-4, FOUR));
  assert.ok(!isDownbeat(1, FOUR) && !isDownbeat(-1, FOUR));
});

test('on its own the clock walks at bpm/60 beats a second', () => {
  const c = new BeatClock(90, 10);
  near(c.beatsAt(10), 0, 1e-12);
  near(c.beatsAt(12), 3, 1e-12, 'two seconds at 90 is three beats');
  near(c.timeOfBeat(3), 12, 1e-12);
  near(c.rateAt(11), 1.5, 1e-12);
  assert.equal(c.following, false);
});

test('a new bpm glides in through the motor and keeps the phase', () => {
  const c = new BeatClock(60, 0);
  c.setBpm(120, 2); // at beat 2
  near(c.beatsAt(2), 2, 1e-9, 'no jump at the change');
  near(c.rateAt(2), 1, 1e-9, 'the rate starts where it was');
  near(c.rateAt(2 + MOTOR_TAU * 8), 2, 1e-3, 'and settles at the new one');
  // Between: monotonic, and timeOfBeat inverts beatsAt on the curve.
  let last = -Infinity;
  for (let t = 2; t < 4; t += 0.05) {
    const b = c.beatsAt(t);
    assert.ok(b > last);
    last = b;
    near(c.timeOfBeat(b), t, 1e-6, 'inverse');
  }
});

test('following a tape takes its speed; releasing keeps the phase and pulls back to bpm', () => {
  const c = new BeatClock(90, 0);
  c.follow(7.25, (90 / 60) * 0.85, 5); // a slowed tape, head at beat 7.25
  assert.equal(c.following, true);
  near(c.rateAt(5), 1.275, 1e-12);
  near(c.beatsAt(6), 8.525, 1e-12);
  c.setBpm(200, 6); // ignored while following
  near(c.rateAt(6), 1.275, 1e-12);
  c.release(90, 6);
  assert.equal(c.following, false);
  near(c.beatsAt(6), 8.525, 1e-9, 'phase held');
  near(c.rateAt(6), 1.275, 1e-9, 'rate held, then');
  near(c.rateAt(6 + MOTOR_TAU * 8), 1.5, 1e-3, 'pulled to the page bpm');
});

test('a tape at rest has no beat to sound', () => {
  const c = new BeatClock(90, 0);
  c.follow(3, 0, 1);
  assert.equal(c.timeOfBeat(4), Infinity);
  const m = new Metronome(T90, sink(), 0);
  m.set(true);
  m.follow(3, 0, 1);
  assert.equal(m.schedule(1, 0.2), 0);
});

test('every beat is scheduled once, ahead, with the downbeat accented', () => {
  const s = sink();
  const m = new Metronome({ bpm: 120, meter: FOUR, origin: 0 }, s, 0); // a beat every 0.5 s
  m.set(true);
  let total = 0;
  for (let now = 0; now <= 4.001; now += 0.04) total += m.schedule(now, 0.12);
  const ks = s.tones.map((t) => Math.round(t.at * 2));
  assert.deepEqual(ks, [0, 1, 2, 3, 4, 5, 6, 7, 8], 'beats 0…8 in 4 s, each once');
  assert.equal(total, 9);
  assert.deepEqual(s.tones.map((t) => t.accent), [true, false, false, false, true, false, false, false, true]);
  for (const t of s.tones) near(t.speed, 120 / TAPE_BPM, 1e-9, 'at 120 the tape runs 4/3');
  assert.equal(s.hushed, 0);
});

test('a beat just gone still sounds, at once; one long gone is lost, not doubled', () => {
  const s = sink();
  const m = new Metronome({ bpm: 60, meter: FOUR, origin: 0 }, s, 0);
  m.set(true);
  m.schedule(0, 0.1); // beat 0
  m.schedule(1.02, 0.1); // beat 1 is 20 ms gone: within grace
  assert.deepEqual(s.tones.map((t) => t.at), [0, 1.02]);
  m.schedule(3.5, 0.1); // beats 2 and 3 are gone for good; nothing until 4
  assert.equal(s.tones.length, 2);
  m.schedule(3.95, 0.1);
  near(s.tones[2].at, 4, 1e-9);
  assert.ok(LATE_GRACE < 0.05);
});

test('a seek backwards hushes what was pending and starts again under the head', () => {
  const s = sink();
  const m = new Metronome({ bpm: 60, meter: FOUR, origin: 0 }, s, 0);
  m.set(true);
  m.follow(10, 1, 100);
  m.schedule(100, 0.5); // beat 10 now
  m.schedule(100.6, 0.5); // beat 11 at 101, ahead
  assert.deepEqual(s.tones.map((t) => t.at), [100, 101]);
  m.follow(2.5, 1, 100.7); // the tape rewound
  m.schedule(100.7, 0.5); // beat 3 comes at 101.2
  assert.equal(s.hushed, 1);
  near(s.tones[2].at, 101.2, 1e-9);
});

test('off forgets the pending tones; on again sounds no stale beat', () => {
  const s = sink();
  const m = new Metronome({ bpm: 60, meter: FOUR, origin: 0 }, s, 0);
  m.set(true);
  m.schedule(0.9, 0.5); // beat 1 at 1.0
  m.set(false);
  assert.equal(s.hushed, 1);
  assert.equal(m.schedule(1.1, 0.5), 0);
  m.set(true);
  m.schedule(1.5, 0.6); // beat 2 at 2.0; beat 1 is long gone
  assert.deepEqual(s.tones.map((t) => t.at), [1, 2]);
});

test('slower is lower: the tone plays at the beat\'s tape speed, and bends through a brake', () => {
  const s = sink();
  const m = new Metronome(T90, s, 0);
  m.set(true);
  m.follow(0, (90 / 60) * 0.7407, 0); // 45→33
  m.schedule(0, 0.1);
  near(s.tones[0].speed, 0.7407, 1e-9);
  near(s.tones[0].speedEnd, 0.7407, 1e-9, 'steady: no bend');
  // The tape stops: released, the motor pulls up from near rest — a tone
  // struck on the way up starts lower than it ends.
  m.follow(0, 0.05, 10);
  m.release(10);
  let bent = null;
  for (let now = 10; now < 12 && !bent; now += 0.02) {
    m.schedule(now, 0.1);
    bent = s.tones[1] ?? null;
  }
  assert.ok(bent, 'a tone came');
  assert.ok(bent.speed < bent.speedEnd, `bends upward: ${bent.speed} → ${bent.speedEnd}`);
  assert.ok(bent.speedEnd <= 1.0001);
  assert.ok(TONE_SECS > 0.1, 'a doo, not a click');
});
