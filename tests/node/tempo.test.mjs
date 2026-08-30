// The beat grid, held to numbers: frames per beat, positions, snapping,
// an origin that is not zero, and a meter that is not 4/4.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = await build({
  entryPoints: [path.join(root, 'src/tempo/tempo.ts')],
  bundle: true,
  write: false,
  format: 'esm',
  target: 'es2022',
  logLevel: 'silent',
});
const { DEFAULT_TEMPO, beatFrames, barFrames, positionAt, formatPosition, snapFrame, clampBpm, TapTempo } = await import(
  `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`
);

test('a quarter-note beat at 90 bpm and 48 kHz is 32 000 frames; a bar is four of them', () => {
  assert.equal(beatFrames(DEFAULT_TEMPO, 48000), 32000);
  assert.equal(barFrames(DEFAULT_TEMPO, 48000), 128000);
  // never hardcoded: 44.1 kHz gives a different beat
  assert.equal(beatFrames(DEFAULT_TEMPO, 44100), 29400);
});

test('positions count from bar 1 beat 1 at the origin', () => {
  assert.equal(formatPosition(positionAt(DEFAULT_TEMPO, 0, 48000)), '1.1');
  assert.equal(formatPosition(positionAt(DEFAULT_TEMPO, 32000 * 5, 48000)), '2.2');
  const p = positionAt(DEFAULT_TEMPO, 16000, 48000);
  assert.equal(p.beat, 1);
  assert.equal(p.phase, 0.5);
});

test('an origin moves the whole grid', () => {
  const t = { ...DEFAULT_TEMPO, origin: 10000 };
  assert.equal(formatPosition(positionAt(t, 10000, 48000)), '1.1');
  assert.equal(positionAt(t, 0, 48000).bar, 0); // before the origin
  assert.equal(snapFrame(t, 10000 + 32000 + 100, 48000), 42000);
});

test('snap goes to the nearest beat, or a division of it', () => {
  assert.equal(snapFrame(DEFAULT_TEMPO, 47999, 48000), 32000);
  assert.equal(snapFrame(DEFAULT_TEMPO, 48001, 48000), 64000);
  assert.equal(snapFrame(DEFAULT_TEMPO, 8001, 48000, 4), 8000); // sixteenths
});

test('3/4 is a model change, not a UI one', () => {
  const t = { ...DEFAULT_TEMPO, meter: { beats: 3, unit: 4 } };
  assert.equal(barFrames(t, 48000), 96000);
  assert.equal(formatPosition(positionAt(t, 96000, 48000)), '2.1');
});

test('bpm is clamped and tap tempo averages', () => {
  assert.equal(clampBpm(10), 40);
  assert.equal(clampBpm(999), 220);
  const tap = new TapTempo();
  assert.equal(tap.tap(0), null);
  assert.equal(tap.tap(500), 120);
  assert.equal(tap.tap(1000), 120);
});
