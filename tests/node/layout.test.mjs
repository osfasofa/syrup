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

const ALL = ['deck-a', 'metronome', 'session', 'xfade', 'deck-b'];

test('the default has every card once', () => {
  assert.deepEqual([...leaves(DEFAULT_LAYOUT)].sort(), [...ALL].sort());
});

test('a move keeps every card exactly once, whatever the zone', () => {
  for (const zone of ['left', 'right', 'top', 'bottom', 'swap']) {
    const t = move(DEFAULT_LAYOUT, 'deck-b', 'metronome', zone);
    assert.deepEqual([...leaves(t)].sort(), [...ALL].sort(), zone);
  }
});

test('dropping B left of A puts them side by side in the same row', () => {
  const t = move(DEFAULT_LAYOUT, 'deck-b', 'deck-a', 'left');
  assert.equal(t.kind, 'split');
  assert.equal(t.dir, 'row');
  assert.deepEqual(t.children.slice(0, 2).map((c) => c.id), ['deck-b', 'deck-a']);
});

test('removing the last card of a split collapses it', () => {
  let t = DEFAULT_LAYOUT;
  for (const id of ['session', 'xfade']) t = remove(t, id);
  // the middle column is now a single card, not a one-child split
  const middle = t.children[1];
  assert.equal(middle.kind, 'card');
  assert.equal(middle.id, 'metronome');
});

const card = (id) => ({ kind: 'card', id });
const withRack = { kind: 'split', dir: 'row', children: [card('deck-a'), { kind: 'split', dir: 'col', rack: { id: 'sofa', name: 'sofa' }, children: [card('metronome'), card('session')] }, card('deck-b')] };

test('a named rack keeps its frame down to one card; empty, it is gone', () => {
  let t = remove(withRack, 'session');
  const rack = t.children[1];
  assert.equal(rack.kind, 'split', 'a rack with one card is still a rack');
  assert.equal(rack.rack?.name, 'sofa');
  assert.deepEqual(leaves(rack), ['metronome']);
  t = remove(t, 'metronome');
  assert.equal(t.children.length, 2, 'an empty rack is gone');
});

test('a move keeps the rack it happened in', () => {
  const t = move(withRack, 'deck-b', 'metronome', 'bottom');
  const rack = t.children[1];
  assert.equal(rack.rack?.id, 'sofa');
  assert.deepEqual(leaves(rack), ['metronome', 'deck-b', 'session'], 'dropped below the metronome, inside the rack');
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
