// The rack as a value (UX-006), held to numbers: a rack from another build
// loses only the cards we lack; a card it never met starts hidden; garbage
// is null; the three policies do what the table says; sameness ignores the
// order sets were written in; locks never travel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = await build({ entryPoints: [path.join(root, 'src/ui/rack.ts')], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent' });
const { snapshot, parseRack, applyRack, sameRack, resolve, onMove, onRemoteRack, onPeerRack, loadRackMem, saveRackMem, isPolicy, pageOrder } = await import(
  `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`
);

const KNOWN = ['deck-a', 'cassette', 'crate', 'session', 'deck-b'];
const card = (id) => ({ kind: 'card', id });
const row = (...children) => ({ kind: 'split', dir: 'row', children });
const col = (...children) => ({ kind: 'split', dir: 'col', children });
const desk = () => ({ tree: row(card('deck-a'), col(card('cassette'), card('crate'), card('session')), card('deck-b')), hidden: [], minimised: [], locked: ['deck-a'] });
const leaves = (n) => (n.kind === 'card' ? [n.id] : n.children.flatMap(leaves));

test('a snapshot is a deep copy without locks', () => {
  const d = desk();
  const p = snapshot(d);
  assert.equal(p.v, 1);
  assert.deepEqual(leaves(p.tree), leaves(d.tree));
  assert.ok(!('locked' in p));
  p.tree.children[0].id = 'x';
  assert.equal(d.tree.children[0].id, 'deck-a', 'the desk is untouched');
});

test('a rack from another build loses only the cards we lack; one it never met starts hidden', () => {
  const p = { v: 1, tree: row(card('deck-a'), col(card('cassette'), card('radio')), card('deck-b')), hidden: ['nothing-here'], minimised: ['radio', 'cassette'] };
  const r = parseRack(p, KNOWN);
  assert.ok(r);
  assert.deepEqual(leaves(r.tree), ['deck-a', 'cassette', 'deck-b'], 'radio dropped, the column collapsed');
  assert.deepEqual([...r.hidden].sort(), ['crate', 'session'], 'known cards it never met are hidden');
  assert.deepEqual(r.minimised, ['cassette']);
  assert.equal(parseRack({ v: 2, tree: card('deck-a') }, KNOWN), null);
  assert.equal(parseRack({ v: 1, tree: { kind: 'split', dir: 'row', children: [] } }, KNOWN), null);
  assert.equal(parseRack({ v: 1, tree: row(card('deck-a'), card('deck-a')) }, KNOWN), null, 'a card twice is refused');
  assert.equal(parseRack({ v: 1, tree: card('radio') }, KNOWN), null, 'nothing left is nothing');
  assert.equal(parseRack('nope', KNOWN), null);
});

test('applying a rack keeps this desk\'s locks; sameness ignores set order', () => {
  const d = desk();
  const p = snapshot(desk());
  p.hidden = ['crate', 'session'];
  const st = applyRack(p, d);
  assert.deepEqual(st.locked, ['deck-a']);
  assert.deepEqual(st.hidden, ['crate', 'session']);
  const q = { ...p, hidden: ['session', 'crate'] };
  assert.ok(sameRack(p, q));
  assert.ok(!sameRack(p, { ...p, minimised: ['deck-b'] }));
  assert.ok(!sameRack(p, null) && sameRack(null, null));
  assert.ok(isPolicy('seed') && !isPolicy('open'));
  assert.deepEqual(pageOrder(p), ['deck-a', 'cassette', 'deck-b']);
});

test('offer (and unminted): the personal desk, always; a move saves it; nothing remote applies', () => {
  const personal = desk();
  const roomRack = snapshot({ ...desk(), tree: row(card('deck-b'), card('deck-a')) });
  for (const policy of [null, 'offer']) {
    const r = resolve({ policy, preset: roomRack, live: null }, { visited: false, follow: null }, personal);
    assert.equal(r.source, 'personal');
    assert.deepEqual(leaves(r.layout.tree), leaves(personal.tree));
    assert.deepEqual(onMove(policy, personal), { personal: true, memory: false, hello: false, wind: null });
    assert.equal(onRemoteRack(policy, { visited: true, follow: 'room' }, false), 'ignore');
  }
});

test('shared: the room\'s rack is the desk (live over preset); a move winds; own echo ignored', () => {
  const personal = desk();
  const preset = snapshot({ ...desk(), tree: row(card('deck-b'), card('deck-a')) });
  const live = snapshot({ ...desk(), tree: row(card('cassette'), card('deck-a')) });
  const mem = { visited: false, follow: null, local: { ...desk(), locked: ['crate'] } };
  const r1 = resolve({ policy: 'shared', preset, live: null }, mem, personal);
  assert.equal(r1.source, 'room-preset');
  assert.deepEqual(leaves(r1.layout.tree)[0], 'deck-b');
  assert.deepEqual(r1.layout.locked, ['crate'], 'locks come from the room memory');
  const r2 = resolve({ policy: 'shared', preset, live }, mem, personal);
  assert.equal(r2.source, 'room-live');
  assert.equal(leaves(r2.layout.tree)[0], 'cassette');
  const r3 = resolve({ policy: 'shared', preset: null, live: null }, mem, personal);
  assert.equal(r3.source, 'personal', 'nothing from the room yet: the personal desk until it arrives');
  const mv = onMove('shared', personal);
  assert.ok(mv.wind && sameRack(mv.wind, snapshot(personal)) && mv.memory && !mv.personal);
  assert.equal(onRemoteRack('shared', mem, true), 'ignore');
  assert.equal(onRemoteRack('shared', mem, false), 'apply');
});

test('seed: seated once, then yours; follow the room or a person by choice', () => {
  const personal = desk();
  const preset = snapshot({ ...desk(), tree: row(card('deck-b'), card('deck-a')) });
  const first = resolve({ policy: 'seed', preset, live: null }, { visited: false, follow: null }, personal);
  assert.equal(first.source, 'room-preset');
  assert.ok(first.mem.visited && first.mem.local);
  assert.equal(leaves(first.layout.tree)[0], 'deck-b');
  // A move is theirs: saved in the room memory, told through presence, never wound.
  assert.deepEqual(onMove('seed', first.layout), { personal: false, memory: true, hello: true, wind: null });
  const mine = { ...first.mem.local, tree: row(card('session'), card('deck-a')) };
  const mem2 = { ...first.mem, local: mine };
  const live = snapshot({ ...desk(), tree: row(card('crate'), card('deck-a')) });
  const again = resolve({ policy: 'seed', preset, live }, mem2, personal);
  assert.equal(again.source, 'mine-in-room');
  assert.equal(leaves(again.layout.tree)[0], 'session', 'the room moved; my desk in it did not');
  assert.equal(onRemoteRack('seed', mem2, false), 'ignore');
  const following = resolve({ policy: 'seed', preset, live }, { ...mem2, follow: 'room' }, personal);
  assert.equal(following.source, 'room-live');
  assert.equal(leaves(following.layout.tree)[0], 'crate');
  assert.equal(onRemoteRack('seed', { ...mem2, follow: 'room' }, false), 'apply');
  const theirs = snapshot({ ...desk(), tree: row(card('deck-b'), card('session')) });
  const person = resolve({ policy: 'seed', preset, live, shown: { pokey: theirs } }, { ...mem2, follow: 'pokey' }, personal);
  assert.equal(person.source, 'followed');
  assert.equal(leaves(person.layout.tree)[1], 'session');
  assert.equal(onPeerRack('seed', { ...mem2, follow: 'pokey' }, 'pokey'), 'apply');
  assert.equal(onPeerRack('seed', { ...mem2, follow: 'pokey' }, 'mango'), 'ignore');
  const gone = resolve({ policy: 'seed', preset, live }, { ...mem2, follow: 'pokey' }, personal);
  assert.equal(gone.source, 'mine-in-room', 'a followed person who left: my desk stands');
  const bare = resolve({ policy: 'seed', preset: null, live: null }, { visited: false, follow: null }, personal);
  assert.equal(bare.source, 'personal');
  assert.ok(bare.mem.visited, 'an unfurnished seed room still seats you, on your own desk');
});

test('room memory round-trips through a store and is held to known cards', () => {
  const store = new Map();
  const s = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const mem = { visited: true, follow: 'pokey', local: { ...desk(), tree: row(card('deck-a'), card('radio')), locked: ['radio', 'deck-a'] } };
  saveRackMem('cobalt-cabin-385', mem, s);
  const back = loadRackMem('cobalt-cabin-385', KNOWN, s);
  assert.equal(back.follow, 'pokey');
  assert.ok(back.visited);
  assert.deepEqual(leaves(back.local.tree), ['deck-a']);
  assert.deepEqual(back.local.locked, ['deck-a']);
  assert.deepEqual(loadRackMem('nowhere', KNOWN, s), { visited: false, follow: null });
  assert.deepEqual(loadRackMem('x', KNOWN, null), { visited: false, follow: null }, 'no store, no memory');
});
