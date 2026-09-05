import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
// Seeded for the newborn boot: born plain, then the satchel is seeded and
// the page reloaded — the sanctioned way to "learn" in a suite.
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
await p.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'mango');
  } catch {}
});
await p.goto(process.argv[2] ?? 'http://[::1]:5180/');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1000);
await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 15000 });
const origin = await p.evaluate(() => window.__syrup.session().spool.code);
// unlearned, /branch is nobody
await p.fill('#say', '/branch the cellar');
await p.press('#say', 'Enter');
await p.waitForTimeout(300);
const denied = await p.evaluate(() => window.__syrup.settingsHelp());
ok('unlearned /branch answers as unknown', denied.includes('no /branch here'), denied);
// the satchel teaches both (seeded, then reloaded)
await p.evaluate(() => localStorage.setItem('syrup.spells.v1', JSON.stringify(['/world', '/branch'])));
await p.reload();
await p.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 15000 });
await p.waitForTimeout(800);
await p.fill('#say', '/');
await p.evaluate(() => document.getElementById('say').dispatchEvent(new Event('input')));
await p.waitForTimeout(150);
const learned = await p.evaluate(() => [...document.querySelectorAll('#sayhints button')].map(b2 => b2.textContent).join(' '));
ok('the satchel teaches /world and /branch', learned.includes('/world') && learned.includes('/branch'), learned);
// branch with the key
await p.fill('#say', '/branch the cellar');
await p.press('#say', 'Enter');
await p.waitForTimeout(300);
const chips = await p.evaluate(() => [...document.querySelectorAll('#sayhints button')].map(b2 => b2.textContent));
ok('the branch asks who may follow', chips.length === 2 && chips[0].includes('everyone here may follow') && chips[1].includes('only those I bring'), JSON.stringify(chips));
await p.evaluate(() => { [...document.querySelectorAll('#sayhints button')][0].click(); });
await p.waitForTimeout(200);
// Step two (UX-006): the child's rack policy, minted with it.
const pols = await p.evaluate(() => [...document.querySelectorAll('#sayhints button')].map(b2 => b2.textContent));
ok('then asks the rack policy: shared, seed, offer', pols.length === 3 && pols[0].includes('shared') && pols[1].includes('seed') && pols[2].includes('offer'), JSON.stringify(pols));
await p.evaluate(() => { [...document.querySelectorAll('#sayhints button')][0].click(); });
await p.waitForFunction(() => window.__syrup.settingsHelp().includes('branched off'), null, { timeout: 15000 });
await p.waitForTimeout(800);
const after = await p.evaluate(() => {
  const e = window.__syrup.session().feed().slice(-1)[0];
  const li = [...document.querySelectorAll('#feed li')].find(l => l.textContent.includes('the cellar'));
  return {
    kind: e.kind, role: e.data.role, body: e.body, keyed: /[#&]k=/.test(e.data.link ?? ''),
    chip: !!li?.querySelector('.tunnel:not(.locked)'),
    ring: document.getElementById('linkslist').textContent.includes('the cellar'),
  };
});
ok('an offshoot door stands in the chat, keyed', after.kind === 'spool' && after.role === 'offshoot' && after.body === 'the cellar' && after.keyed && after.chip, JSON.stringify(after));
ok('the child joins the key ring by name', after.ring);
// the world sees the door
await p.fill('#say', '/world');
await p.press('#say', 'Enter');
await p.waitForTimeout(500);
const world = await p.evaluate(() => [...document.querySelectorAll('#doorlist li')].map(li => li.textContent.slice(0, 40)));
ok('the world shows the branch', world.some(r => r.includes('the cellar')), JSON.stringify(world).slice(0, 120));
// walk in: /go by petname; the child remembers home, locked
await p.fill('#say', '/go the cellar');
await p.press('#say', 'Enter');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 25000 });
await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 }).catch(() => {});
await p.waitForTimeout(1200);
const inside = await p.evaluate((og) => {
  const sess = window.__syrup.session();
  const home = sess ? sess.feed().find(e => e.kind === 'spool' && e.data.role === 'home') : null;
  const li = [...document.querySelectorAll('#feed li')].find(l => l.textContent.includes(og));
  return {
    here: sess?.spool.code ?? '(none)',
    moved: (sess?.spool.code ?? '') !== og,
    home: !!home, homeSealed: home ? !/[#&]k=/.test(home.data.link ?? '') : false, homeName: home?.body ?? '',
    // the DATA is sealed; the CHIP shows open to the returning creator,
    // whose ring holds the origin's key (the flip, charter 59)
    openChip: !!li?.querySelector('.tunnel:not(.locked)'),
  };
}, origin);
ok('/go by petname walks into the branch', inside.moved, inside.here);
ok('the child knows home — sealed data, open to the key-holder', inside.home && inside.homeSealed && inside.openChip, JSON.stringify(inside));
const minted = await p.evaluate(() => { const m = window.__syrup.session()?.mint(); return m ? { rack: m.data.rack, who: m.data.who, leaves: !!m.data.preset?.tree } : null; });
ok('the child was minted first: rack shared, this desk its preset', !!minted && minted.rack === 'shared' && minted.who === 'mango' && minted.leaves, JSON.stringify(minted));
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
