// Deck B is deck A, stamped: one instrument, two instances (owner, 2026-09-05).
// The charter counts two platters on the page, so both sections stay in
// index.html; this script rewrites B from A so they can never drift, and
// tests/node/decks.test.mjs fails the build if they have.
//   node scripts/stamp-deck-b.mjs        # rewrite index.html
//   node scripts/stamp-deck-b.mjs --check  # exit 1 if B differs from A
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'index.html');

export function sections(html) {
  const grab = (id) => {
    const start = html.indexOf(`<section class="deck card" id="${id}"`);
    if (start < 0) throw new Error(`no ${id}`);
    const end = html.indexOf('\n      </section>', start) + '\n      </section>'.length;
    return { start, end, text: html.slice(start, end) };
  };
  return { a: grab('deck-a'), b: grab('deck-b') };
}

/** A's section as B's: the id, the letter, the labels. */
export function stamp(aText) {
  return aText.replace(/deck-a/g, 'deck-b').replace(/data-deck="a"/g, 'data-deck="b"').replace(/platter A\b/g, 'platter B').replace(/DECK A\b/g, 'DECK B');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const html = readFileSync(file, 'utf8');
  const { a, b } = sections(html);
  const want = stamp(a.text);
  if (process.argv.includes('--check')) {
    if (want !== b.text) {
      console.error('deck B has drifted from deck A — run node scripts/stamp-deck-b.mjs');
      process.exit(1);
    }
    console.log('deck B is deck A, stamped');
  } else {
    writeFileSync(file, html.slice(0, b.start) + want + html.slice(b.end));
    console.log(want === b.text ? 'deck B already matched' : 'deck B restamped from deck A');
  }
}
