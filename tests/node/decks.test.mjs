// One instrument, two instances (owner, 2026-09-05): deck B's markup is deck
// A's, stamped. The charter counts two platters on the page, so both stay in
// index.html; this test is what keeps them one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sections, stamp } from '../../scripts/stamp-deck-b.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');

test('deck B is deck A, stamped — same instrument, two instances', () => {
  const { a, b } = sections(html);
  assert.equal(b.text, stamp(a.text), 'deck B drifted from deck A: run node scripts/stamp-deck-b.mjs');
});

test('each deck has its motor and reverse toggles, and the look row', () => {
  const { a } = sections(html);
  for (const role of ['motor', 'reverse', 'stylus', 'groove-hand']) assert.ok(a.text.includes(`data-role="${role}"`), role);
});
