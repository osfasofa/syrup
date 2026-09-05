// The console's patch (UX-007), held to numbers: the pins that exist, the
// welded ones that do not, the defaults as shipped, and the one rule — the
// send never carries in 2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = await build({ entryPoints: [path.join(root, 'src/input/patch.ts')], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent' });
const { DEFAULT_PATCH, canPatch, patched, setPatch, carries, parsePatch, INPUTS, DESTS } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);

test('the pins: seven switches, two welds', () => {
  const pins = INPUTS.flatMap((i) => DESTS.filter((d) => canPatch(i, d)).map((d) => `${i}:${d}`));
  assert.deepEqual(pins, ['mic:record', 'mic:hear', 'mic:send', 'in1:record', 'in1:send', 'in2:record', 'in2:hear']);
  assert.ok(!canPatch('in1', 'hear'), 'the floor is always heard');
  assert.ok(!canPatch('in2', 'send'), 'in 2 is never sent');
});

test('as shipped: everything records, nothing is heard back, the mic and the floor are sent', () => {
  assert.deepEqual(carries(DEFAULT_PATCH, 'record'), ['mic', 'in1', 'in2']);
  assert.deepEqual(carries(DEFAULT_PATCH, 'hear'), []);
  assert.deepEqual(carries(DEFAULT_PATCH, 'send'), ['mic', 'in1']);
});

test('a switch thrown; a weld left alone; the send never lists in 2', () => {
  let st = setPatch(DEFAULT_PATCH, 'mic', 'hear', true);
  assert.ok(patched(st, 'mic', 'hear'));
  assert.ok(!patched(DEFAULT_PATCH, 'mic', 'hear'), 'a new state, the old untouched');
  st = setPatch(st, 'in2', 'send', true);
  assert.equal(st.in2.send, undefined);
  assert.ok(!patched(st, 'in2', 'send'));
  assert.deepEqual(carries(st, 'send'), ['mic', 'in1']);
  st = setPatch(st, 'in1', 'send', false);
  assert.deepEqual(carries(st, 'send'), ['mic']);
  st = setPatch(st, 'in1', 'hear', false);
  assert.ok(!patched(st, 'in1', 'hear'), 'welded: still not a switch');
});

test('a saved patch is read back to the pins that exist', () => {
  const st = parsePatch({ mic: { hear: true }, in2: { send: true, record: false }, junk: 1 });
  assert.ok(patched(st, 'mic', 'hear'));
  assert.ok(patched(st, 'mic', 'record'), 'unsaid pins keep their defaults');
  assert.ok(!patched(st, 'in2', 'record'));
  assert.ok(!patched(st, 'in2', 'send'));
  assert.deepEqual(parsePatch(null), DEFAULT_PATCH);
});
