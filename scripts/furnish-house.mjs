// FURNISH THE HOUSE — CAMPAIGN.md §5, scripted. Run ONCE per house.
//
//   node scripts/furnish-house.mjs <base-url>                       # a fresh copy (rehearsal)
//   node scripts/furnish-house.mjs <base-url> <antechamber keyed link>   # grow a REAL antechamber
//
// Builds the chain antechamber → vault → attic → cellar → porch → garage:
// each room gets its scene, its word, and the key to the next room lying
// on the floor; every onward door is sealed. One FRESH browser context per
// room, lingering, then leave() before closing (HANDOFF §5 durability).
// Refuses to touch a room that already holds a scene — it grows, never
// regenerates. With a real antechamber the vault is found by speaking the
// oldest password there is; nothing already in the room is re-hidden.
//
// This file is the answer key (the words are in CAMPAIGN.md); fine while
// the repo is private — scrub with the rest if it ever flips public.
import { chromium } from '../node_modules/playwright-core/index.mjs';

const base = process.argv[2];
const root = process.argv[3] ?? null;
if (!base) {
  console.error('usage: node scripts/furnish-house.mjs <base-url> [antechamber keyed link]');
  process.exit(2);
}
const HOUSE = 'the house';
const SPELLS = ['/world', '/branch', '/key', '/hide', '/scene'];

// The prose — blessed 2026-09-03 (CAMPAIGN §3). Bracketed phrases are chips.
const P = {
  antechamber:
    'one lamp. spools on every wall, each one a story somebody left. behind the shelving, a heavy door with no handle — the kind that only answers the oldest password there is. [ look at the shelves ] [ go: the vault ]',
  shelves: 'hand-labelled, every one. somebody loved these enough to name them. one shelf sits empty, dusted, waiting on yours.',
  moonlight: 'the walls remember everything said in this house',
  vault: 'the vault. cold, close, dark — money never lived here; memories did. above you, painted shut, a window in the roof. say what it is and mean it.',
  attic: 'the attic sees everything — the whole grounds laid out like a map somebody drew from memory. a chest of old keys. and in the corner, grinning, the one every house keeps.',
  cellar:
    'stairs down, a bare bulb. during the dry years this room had a second name and a knock. rooms like this open for a word said easy. house rules: leave a word of your own in the walls before you go.',
  porch:
    "the porch. the yard runs down to a family tree older than the house, every branch somebody's. out here nobody types first — say it out loud, then write it down. that's how anything gets remembered. give the yard a good one.",
  garage:
    "the garage. two turntables under a dropcloth, a crate of records, a deck still warm. you knew this room before you knew your name. it was yours. it's all yours. the last lesson is the first thing this house ever taught: take it slow.",
  home: 'welcome home. now go build somebody a house.',
};

const b = await chromium.launch({ channel: 'chrome', headless: true });
const absolutize = (link) => (link.startsWith('#') ? new URL(link, base).href : link);

async function open(url) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p = await ctx.newPage();
  await p.addInitScript(
    ({ name, spells }) => {
      localStorage.setItem('syrup.awake.v1', '2');
      localStorage.setItem('syrup.name', name);
      localStorage.setItem('syrup.spells.v1', JSON.stringify(spells));
    },
    { name: HOUSE, spells: SPELLS },
  );
  await p.goto(url);
  await p.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 30000 });
  // let the relay's copy land before judging the room
  await p.waitForTimeout(3000);
  return { p, ctx };
}
const say = async (p, t, ms = 600) => {
  await p.fill('#say', t);
  await p.press('#say', 'Enter');
  await p.waitForTimeout(ms);
};
const tape = (p) => p.evaluate(() => window.__syrup.settingsHelp());
async function stashLink(p, pick) {
  const reg = await p.evaluate(() => JSON.parse(localStorage.getItem('spools:stash') ?? '{}'));
  for (const [code, row] of Object.entries(reg)) if (row.link && /[#&]k=/.test(row.link) && pick(code, row)) return { code, link: absolutize(row.link) };
  return null;
}
async function branchLocked(p, name) {
  await say(p, `/branch ${name}`, 300);
  await p.evaluate(() => {
    [...document.querySelectorAll('#sayhints button')][1].click();
  });
  await p.waitForFunction(() => window.__syrup.settingsHelp().includes('branched off'), null, { timeout: 20000 });
  await p.waitForTimeout(800);
  const child = await stashLink(p, (_c, row) => row.label === name);
  if (!child) throw new Error(`no keyed link for ${name} in the registry`);
  return child;
}
async function assertBare(p, name) {
  const has = await p.evaluate(() => !!window.__syrup.session().scene());
  if (has) throw new Error(`${name} already holds a scene — this script grows nothing twice`);
}
async function leave(p, ctx) {
  // linger so the relay hears every wind, then flush the pocket
  await p.waitForTimeout(10000);
  await p.evaluate(() => {
    window.__left = false;
    window.__syrup
      .session()
      .spool.leave()
      .then(() => {
        window.__left = true;
      })
      .catch(() => {
        window.__left = true;
      });
  });
  await p.waitForFunction(() => window.__left === true, null, { timeout: 30000 });
  await ctx.close();
}

const map = {};
const step = (s) => console.log(`· ${s}`);

// ---- the antechamber
{
  const { p, ctx } = await open(root ?? base);
  const link = await p.evaluate(() => window.__syrup.session().link);
  await assertBare(p, 'the antechamber');
  // name the room first: the home door every branch winds back wears it
  await say(p, '/spool the antechamber', 300);
  await say(p, `/scene ${P.antechamber}`);
  await say(p, `/hide "look at the shelves" ${P.shelves}`);
  let vault;
  if (root) {
    await say(p, 'opensesame', 1500);
    const code = /— (\S+) is on your ring/.exec(await tape(p))?.[1];
    if (!code) throw new Error(`opensesame did not hand over the vault (tape: ${await tape(p)})`);
    vault = await stashLink(p, (c) => c === code);
    if (!vault) throw new Error('the vault key never reached the registry');
  } else {
    vault = await branchLocked(p, 'the vault');
    await say(p, `/hide opensesame the vault`);
    await say(p, `/hide moonlight ${P.moonlight}`);
  }
  map.antechamber = link;
  map.vault = vault.link;
  step(`antechamber furnished — ${link}`);
  await leave(p, ctx);
}

// ---- the chain: room, its prose, its word + grant, and the next room
const chain = [
  ['vault', P.vault, 'skylight', '/world', 'the attic', 'attic'],
  ['attic', P.attic, 'skeleton', '/key', 'the cellar', 'cellar'],
  ['cellar', P.cellar, 'speakeasy', '/hide', 'the porch', 'porch'],
  ['porch', P.porch, 'holler', '/branch', 'the garage', 'garage'],
];
for (const [room, prose, word, grant, nextName, nextKey] of chain) {
  const { p, ctx } = await open(map[room]);
  await assertBare(p, `the ${room}`);
  await say(p, `/spool the ${room}`, 300);
  await say(p, `/scene ${prose}`);
  await say(p, `/hide ${word} ${grant}`);
  const next = await branchLocked(p, nextName);
  await say(p, `/key ${nextName}`);
  map[nextKey] = next.link;
  step(`${room} furnished — the ${room}'s word grants ${grant}; ${nextName} stands sealed, its key on the floor`);
  await leave(p, ctx);
}

// ---- the garage: the summit
{
  const { p, ctx } = await open(map.garage);
  await assertBare(p, 'the garage');
  await say(p, '/spool the garage', 300);
  await say(p, `/scene ${P.garage}`);
  for (const g of ['/mount', '/disc', '/scene', '/instrument']) await say(p, `/hide slowdown ${g}`);
  await say(p, `/hide slowdown ${P.home}`);
  step('garage furnished — slowdown grants the instrument and sends you home');
  await leave(p, ctx);
}

await b.close();
console.log('\nthe house, room by room (keyed links — the answer key):');
console.log(JSON.stringify(map, null, 2));
console.log('\nhand out the antechamber. walk it as a newborn before telling a soul:');
console.log(`  node tests/browser/house.mjs '${map.antechamber}'`);
