import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
const base = process.argv[2] ?? 'http://[::1]:5180/';
// Seeded for the newborn boot: A is born holding the builder's spells, B plain.
const mk = async (url, name, spells = []) => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
  await p.addInitScript(({ name, spells }) => {
    try {
      localStorage.setItem('syrup.awake.v1', '2');
      if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
      localStorage.setItem('syrup.name', name);
      if (spells.length) localStorage.setItem('syrup.spells.v1', JSON.stringify(spells));
    } catch {}
  }, { name, spells });
  await p.goto(url);
  await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
  await p.waitForTimeout(800);
  await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 20000 });
  return p;
};
const say = async (p, t) => { await p.fill('#say', t); await p.press('#say', 'Enter'); await p.waitForTimeout(500); };

// A builds a locked attic and hides two secrets
const pA = await mk(base, 'screw', ['/world', '/branch', '/key', '/hide']);
const link = await pA.evaluate(() => window.__syrup.session().link);
await say(pA, '/branch the attic');
await pA.evaluate(() => { [...document.querySelectorAll('#sayhints button')][1].click(); });
await pA.waitForFunction(() => window.__syrup.settingsHelp().includes('branched off'), null, { timeout: 15000 });
await pA.waitForTimeout(400);
const atticCode = await pA.evaluate(() => /#spool=([^&\s]+)/.exec(window.__syrup.session().feed().slice(-1)[0].data.link)?.[1] ?? '');
await say(pA, '/hide opensesame the attic');
await pA.waitForTimeout(400);
const hid1 = await pA.evaluate(() => window.__syrup.settingsHelp());
ok('A hides a key behind a word', hid1.includes('a key to the attic'), hid1);
await say(pA, '/hide moonlight the walls remember everything');
await pA.waitForTimeout(400);
const hid2 = await pA.evaluate(() => window.__syrup.settingsHelp());
ok('A hides a whisper behind another', hid2.includes('a whisper'), hid2);
await say(pA, '/hide');
await pA.waitForTimeout(300);
const count = await pA.evaluate(() => window.__syrup.settingsHelp());
ok('bare /hide counts the room\'s secrets', count.includes('hides 2'), count);

// B arrives: no secrets visible, the gift sealed even in raw entries
const pB = await mk(link, 'pokey');
await pB.waitForTimeout(1000);
const bSees = await pB.evaluate(() => ({
  rows: document.querySelectorAll('#feed li').length,
  locked: !!document.querySelector('#feed .tunnel.locked'),
  sealedBox: window.__syrup.session().spool.entries
    .filter(e => e.kind === 'trigger')
    .every(e => !String(e.data.box).includes('spool=') && !String(e.data.box).includes('http')),
  triggers: window.__syrup.session().spool.entries.filter(e => e.kind === 'trigger').length,
}));
ok('B sees the locked door and NO trace of secrets in the feed', bSees.locked && bSees.rows <= 6, String(bSees.rows));
ok('the gifts are sealed even in raw entries', bSees.triggers === 2 && bSees.sealedBox, JSON.stringify({ t: bSees.triggers }));
// a wrong word does nothing
await say(pB, 'abracadabra');
const nothing = await pB.evaluate(() => window.__syrup.settingsHelp());
ok('a wrong word stirs nothing', !nothing.includes('hidden key') && !nothing.includes('whisper:'), nothing.slice(0, 40));
// the right word opens the way
await say(pB, 'opensesame');
await pB.waitForFunction(() => window.__syrup.settingsHelp().includes('hidden key'), null, { timeout: 10000 });
await pB.waitForTimeout(1000);
const keyed = await pB.evaluate((ac) => ({
  help: window.__syrup.settingsHelp(),
  open: [...document.querySelectorAll('#feed .tunnel')].some(t => t.textContent.includes(ac) && !t.classList.contains('locked')),
}), atticCode);
ok('speaking the word puts the key on the ring', keyed.help.includes(atticCode), keyed.help);
ok('the locked door opens at the word', keyed.open);
// and the whisper answers
await say(pB, 'moonlight');
await pB.waitForFunction(() => window.__syrup.settingsHelp().includes('whisper'), null, { timeout: 10000 });
const whisper = await pB.evaluate(() => window.__syrup.settingsHelp());
ok('the whisper answers its word', whisper.includes('the walls remember everything'), whisper);
// B walks through the once-locked door
await pB.evaluate(() => window.__syrup.stage.go(0));
await pB.click('#feed .tunnel:not(.locked)');
await pB.waitForFunction(() => !!window.__syrup, null, { timeout: 25000 });
await pB.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 }).catch(() => {});
await pB.waitForTimeout(800);
const inside = await pB.evaluate(() => window.__syrup.session()?.spool.code ?? '(none)');
ok('B stands inside the attic', inside === atticCode, inside);
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
