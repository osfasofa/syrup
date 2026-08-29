// The crossfader's law, held to numbers. The module under test is the one the
// page uses — bundled here with esbuild rather than mocked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = await build({
  entryPoints: [path.join(root, 'src/mixer/xfade.ts')],
  bundle: true,
  write: false,
  format: 'esm',
  target: 'es2022',
  logLevel: 'silent',
});
const { gains, effective } = await import(
  `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`
);

const st = (position, hamster = false, cut = null) => ({ position, hamster, cut });
const close = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) < eps, `${x} ≠ ${y}`);

test('ends are exact: all A at 0, all B at 1', () => {
  const l = gains(st(0));
  close(l.a, 1);
  close(l.b, 0);
  const r = gains(st(1));
  close(r.a, 0);
  close(r.b, 1);
});

test('equal power: a² + b² = 1 at every position, and the middle is −3 dB each', () => {
  for (let i = 0; i <= 100; i += 1) {
    const g = gains(st(i / 100));
    close(g.a * g.a + g.b * g.b, 1);
  }
  const m = gains(st(0.5));
  close(m.a, Math.SQRT1_2);
  close(m.b, Math.SQRT1_2);
});

test('hamster reverses the fader; the stored position does not move', () => {
  const s = st(0.2, true);
  close(effective(s), 0.8);
  assert.equal(s.position, 0.2);
});

test('a cut overrides everything and letting go returns exactly where the fader was', () => {
  const s = st(0.37, true, 'a');
  close(effective(s), 0);
  s.cut = 'b';
  close(effective(s), 1);
  s.cut = null;
  close(effective(s), 1 - 0.37);
});

test('position is clamped', () => {
  close(effective(st(-3)), 0);
  close(effective(st(7)), 1);
});
