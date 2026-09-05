// WALK THE HOUSE as a newborn (CAMPAIGN.md §5 step 6 — "the walk is the
// test"). One visitor, one context, the whole chain: antechamber → vault →
// attic → cellar → porch → garage, every word spoken, every key taken.
//
//   node tests/browser/house.mjs '<antechamber keyed link>'
//
// Leaves notes in the house's rooms (a player talks); that is the game.
import { chromium } from '../../node_modules/playwright-core/index.mjs';
const ante = process.argv[2];
if (!ante) {
  console.error("usage: node tests/browser/house.mjs '<antechamber keyed link>'");
  process.exit(2);
}
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x = '') => {
  console.log(c ? '  ok ' : 'FAIL ', n, x);
  if (!c) fail.push(n);
};
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
await p.addInitScript(() => {
  localStorage.setItem('syrup.awake.v1', '2');
  if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
  localStorage.setItem('syrup.name', 'walker');
});
const say = async (t, ms = 700) => {
  await p.fill('#say', t);
  await p.press('#say', 'Enter');
  await p.waitForTimeout(ms);
};
const tape = () => p.evaluate(() => window.__syrup.settingsHelp());
const log = () => p.evaluate(() => window.__syrup.noticeLog());
const spells = () => p.evaluate(() => JSON.parse(localStorage.getItem('syrup.spells.v1') ?? '[]'));
/** Wait for the room to speak (its scene's first words in the log). */
async function hear(first) {
  await p.waitForFunction((f) => !!window.__syrup?.session() && window.__syrup.noticeLog().some((t) => t.startsWith(f)), first, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(800);
  return (await log()).some((t) => t.startsWith(first));
}
/** `go` reloads the page; poll until we stand in a room that speaks `first`. */
async function walk(door, first) {
  await say(`go ${door}`, 300);
  const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    try {
      const there = await p.evaluate((f) => !!window.__syrup?.session() && window.__syrup.noticeLog().some((t) => t.startsWith(f)), first);
      if (there) break;
    } catch {
      /* navigating */
    }
    await p.waitForTimeout(500);
  }
  await p.waitForTimeout(800);
  return (await log()).some((t) => t.startsWith(first));
}
async function word(w, grant) {
  await say(w, 1200);
  const s = await spells();
  ok(`${w} grants ${grant}`, s.includes(grant), JSON.stringify(s));
}
async function takeKey(room) {
  await say('take key', 900);
  ok(`the key to the ${room} goes on the ring`, (await tape()).includes('on your ring now'), await tape());
}

// ---- I. the antechamber
await p.goto(ante);
ok('the antechamber speaks first', await hear('one lamp.'), JSON.stringify((await log()).slice(0, 3)));
const arrival = await p.evaluate(() => ({ chips: [...document.querySelectorAll('#choices button')].map((x) => x.textContent), log: window.__syrup.noticeLog() }));
ok('two chips stand: the shelves and the vault', arrival.chips.length === 2, JSON.stringify(arrival.chips));
ok('the vault stands locked among the ways on', arrival.log.some((t) => t.includes('the vault 🔒')), '');
await p.evaluate(() => {
  [...document.querySelectorAll('#choices button')][0].click();
});
await p.waitForTimeout(1200);
ok('the shelves whisper back', (await tape()).includes('hand-labelled'), await tape());
await say('go: the vault', 900);
ok('the vault door talks back, locked', (await tape()).includes('locked'), await tape());
await say('opensesame', 1500);
ok('the oldest password hands over the vault key', (await tape()).includes('on your ring'), await tape());
ok('/world is not yet yours', !(await spells()).includes('/world'), '');

// ---- II. the vault
ok('the vault speaks', await walk('the vault', 'the vault.'), JSON.stringify((await log()).slice(0, 3)));
await word('skylight', '/world');
await takeKey('attic');

// ---- III. the attic
ok('the attic speaks', await walk('the attic', 'the attic sees'), '');
await word('skeleton', '/key');
await takeKey('cellar');

// ---- IV. the cellar
ok('the cellar speaks', await walk('the cellar', 'stairs down'), '');
await word('speakeasy', '/hide');
await takeKey('porch');

// ---- V. the porch
ok('the porch speaks', await walk('the porch', 'the porch.'), '');
await word('holler', '/branch');
await takeKey('garage');

// ---- VI. the garage — the summit
ok('the garage speaks', await walk('the garage', 'the garage.'), '');
await say('slowdown', 2500);
const summit = await p.evaluate(() => ({
  spells: JSON.parse(localStorage.getItem('syrup.spells.v1') ?? '[]'),
  log: window.__syrup.noticeLog(),
  instrument: document.body.classList.contains('instrument'),
  modeKey: getComputedStyle(document.querySelector('.moderow')).display !== 'none',
}));
for (const g of ['/mount', '/disc', '/scene', '/instrument']) ok(`slowdown grants ${g}`, summit.spells.includes(g), '');
ok('the house says welcome home', summit.log.some((t) => t.includes('welcome home')), JSON.stringify(summit.log.slice(0, 6)));
ok('the mode key returns to the settings page', summit.instrument && summit.modeKey, JSON.stringify({ instrument: summit.instrument, modeKey: summit.modeKey }));
await say('i', 500);
ok('inventory carries the whole vocabulary', (await tape()).includes('/instrument') && (await tape()).includes('/world'), await tape());

await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green — the house stands');
process.exit(fail.length ? 1 : 0);
