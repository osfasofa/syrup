// The stage's tree operations, held to shape: a move never loses or
// duplicates a card, splits collapse, same-direction splits absorb.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = await build({
  entryPoints: [path.join(root, 'src/ui/layout.ts')],
  bundle: true,
  write: false,
  format: 'esm',
  target: 'es2022',
  logLevel: 'silent',
});
const { DEFAULT_LAYOUT, leaves, move, remove, zoneAt } = await import(
  `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`
);

const ALL = ['deck-a', 'microphone', 'cassette', 'listener', 'crate', 'metronome', 'session', 'xfade', 'deck-b'];

test('the default has every card once', () => {
  assert.deepEqual([...leaves(DEFAULT_LAYOUT)].sort(), [...ALL].sort());
});

test('a move keeps every card exactly once, whatever the zone', () => {
  for (const zone of ['left', 'right', 'top', 'bottom', 'swap']) {
    const t = move(DEFAULT_LAYOUT, 'deck-b', 'cassette', zone);
    assert.deepEqual([...leaves(t)].sort(), [...ALL].sort(), zone);
  }
});

test('dropping B left of A puts them side by side in the same row', () => {
  const t = move(DEFAULT_LAYOUT, 'deck-b', 'deck-a', 'left');
  assert.equal(t.kind, 'split');
  assert.equal(t.dir, 'row');
  assert.deepEqual(t.children.slice(0, 2).map((c) => c.id), ['deck-b', 'deck-a']);
});

test('removing the last card of a split collapses it; a named rack keeps its frame', () => {
  let t = DEFAULT_LAYOUT;
  for (const id of ['metronome', 'session', 'xfade']) t = remove(t, id);
  // the middle column is now the console rack alone, still a rack
  const middle = t.children[1];
  assert.equal(middle.kind, 'split');
  assert.equal(middle.rack?.id, 'console');
  for (const id of ['microphone', 'listener', 'crate']) t = remove(t, id);
  const rack = t.children[1];
  assert.equal(rack.kind, 'split', 'a rack with one card is still a rack');
  assert.equal(rack.rack?.name, 'console');
  assert.deepEqual(leaves(rack), ['cassette']);
  t = remove(t, 'cassette');
  assert.equal(t.children.length, 2, 'an empty rack is gone');
});

test('a move keeps the rack it happened in', () => {
  const t = move(DEFAULT_LAYOUT, 'deck-b', 'cassette', 'bottom');
  const middle = t.children[1];
  const rack = middle.children[0];
  assert.equal(rack.rack?.id, 'console');
  assert.deepEqual(leaves(rack), ['microphone', 'cassette', 'deck-b', 'listener', 'crate'], 'dropped below the cassette, inside the console');
});

test('swap exchanges two cards in place', () => {
  const t = move(DEFAULT_LAYOUT, 'deck-a', 'deck-b', 'swap');
  assert.equal(t.children[0].id, 'deck-b');
  assert.equal(t.children[2].id, 'deck-a');
});

test('zones: edges are edges, the middle is a swap', () => {
  const r = { left: 0, top: 0, width: 100, height: 100 };
  assert.equal(zoneAt(r, 5, 50), 'left');
  assert.equal(zoneAt(r, 95, 50), 'right');
  assert.equal(zoneAt(r, 50, 5), 'top');
  assert.equal(zoneAt(r, 50, 95), 'bottom');
  assert.equal(zoneAt(r, 50, 50), 'swap');
});
