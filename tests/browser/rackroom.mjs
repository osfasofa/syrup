// The room is the rack (UX-006), on the real relay, one room per context:
// shared — everyone follows; seed — seated once, then yours, follow by
// choice; offer — never adopted, applied by hand; and a hand on a card is
// shown to the room. Dev: node tests/browser/rackroom.mjs [url]
import { chromium } from '../../node_modules/playwright-core/index.mjs';
const base = process.argv[2] ?? 'http://[::1]:5180/';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x = '') => { console.log((c ? '  ok ' : 'FAIL '), n, x); if (!c) fail.push(n); };
const mk = async (url, name, spells = []) => {
  const c = await b.newContext({ viewport: { width: 1500, height: 1000 }, permissions: ['microphone'] });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', name, e.message));
  await p.addInitScript(({ n, sp }) => { try { localStorage.setItem('syrup.awake.v1', '2'); localStorage.setItem('syrup.name', n); if (sp.length) localStorage.setItem('syrup.spells.v1', JSON.stringify(sp)); } catch {} }, { n: name, sp: spells });
  // The query goes before the fragment: a link carries the room's key there.
  await p.goto(url.includes('#') ? url.replace('#', '?mode=full#') : url + '?mode=full');
  await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
  await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 20000 });
  await p.waitForTimeout(600);
  return p;
};
const order = (p) => p.evaluate(() => window.__syrup.rack().order);
const rack = (p) => p.evaluate(() => window.__syrup.rack());
const say = async (p, text) => { await p.fill('#say', text); await p.press('#say', 'Enter'); await p.waitForTimeout(300); };
const rect = async (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
const drag = async (p, fromSel, toSel, fx = 0.15) => {
  // Saying something scrolls the window to the chat; the desk's headers live at the top.
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(80);
  const a = await rect(p, fromSel); const t = await rect(p, toSel);
  const gx = a.x + Math.min(40, a.w / 2); const gy = a.y + a.h / 2;
  await p.mouse.move(gx, gy); await p.mouse.down();
  const tx = t.x + t.w * fx; const ty = t.y + t.h / 2;
  for (let i = 1; i <= 10; i++) { await p.mouse.move(gx + ((tx - gx) * i) / 10, gy + ((ty - gy) * i) / 10); await p.waitForTimeout(20); }
  await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(250);
};
const until = async (p, fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await p.waitForTimeout(400); } return false; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rackItem = async (p, card, label) => {
  await p.evaluate((id) => window.__syrup.menus.get(id).show('module'), card);
  await p.waitForSelector('.menu-pop[data-menu="module"]');
  await p.click('.menu-pop .mi-sub:has(.mi-label:text-is("rack"))');
  await p.waitForTimeout(100);
  const found = await p.evaluate((l) => { const b2 = [...document.querySelectorAll('.menu-pop .mi-inner .mi')].find((x) => x.querySelector('.mi-label')?.textContent === l); if (!b2) return false; b2.click(); return true; }, label);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  return found;
};

// ---- shared
const A = await mk(base, 'screw');
await say(A, '/rack mint shared');
ok('A mints the room shared', await until(A, async () => (await rack(A)).policy === 'shared'), JSON.stringify(await rack(A)));
await drag(A, '#deck-b > header', '#cassette');
const a1 = await order(A);
ok('A moved deck B beside the cassette', a1.indexOf('deck-b') === a1.indexOf('cassette') - 1 && a1[0] === 'deck-a', JSON.stringify(a1));
const link = await A.evaluate(() => window.__syrup.session().link);
const B = await mk(link, 'pokey');
ok('B lands on the room\'s rack', await until(B, async () => same(await order(B), a1)), JSON.stringify(await order(B)));
await drag(B, '#deck-b > header', '#deck-a');
const b1 = await order(B);
ok('B moved deck B first', b1[0] === 'deck-b', JSON.stringify(b1));
ok('A follows B\'s move', await until(A, async () => same(await order(A), b1)), JSON.stringify(await order(A)));
const bus = await A.evaluate(() => window.__syrup.busText());
ok('A\'s bus names who moved it', bus.includes('pokey') && bus.includes('rack'), bus);
await A.click('#layout-reset');
const preset = ['deck-a', 'microphone', 'cassette', 'listener', 'crate', 'metronome', 'session', 'xfade', 'deck-b'];
ok('reset puts it back as minted, for both', (await until(A, async () => same(await order(A), preset))) && (await until(B, async () => same(await order(B), preset))), JSON.stringify(await order(B)));
// a hand on a card is shown to the room
await B.evaluate(() => window.scrollTo(0, 0));
const hb = await rect(B, '#deck-b > header');
await B.mouse.move(hb.x + 30, hb.y + hb.h / 2); await B.mouse.down();
await B.waitForTimeout(100);
const lifted = await until(A, async () => A.evaluate(() => { const s = document.querySelector('#deck-b > header .lifting-by'); return !!s && !s.hidden && s.textContent.includes('pokey'); }), 8000);
await B.mouse.up();
ok('A sees pokey\'s hand on deck B', lifted);
const line = await A.evaluate(() => window.__syrup.rack().line);
ok('the rack line says shared, minted by screw', line.includes('shared') && line.includes('minted by screw'), line);

// ---- seed: branch a room with the seed policy, walk in fresh
await A.evaluate(() => localStorage.setItem('syrup.spells.v1', JSON.stringify(['/branch'])));
await A.reload(); await A.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 20000 }); await A.waitForTimeout(800);
await drag(A, '#deck-b > header', '#cassette'); // the desk the child inherits
const seedPreset = await order(A);
await say(A, '/branch the cellar');
await A.evaluate(() => [...document.querySelectorAll('#sayhints button')][0].click());
await A.waitForTimeout(200);
await A.evaluate(() => [...document.querySelectorAll('#sayhints button')][1].click());
await A.waitForFunction(() => window.__syrup.settingsHelp().includes('branched off'), null, { timeout: 15000 });
await A.waitForTimeout(3500); // the child leaves (flushes) after 2.5 s
const cellar = await A.evaluate(() => { const e = window.__syrup.session().feed().slice(-1)[0]; return e.data.link; });
const B2 = await mk(cellar, 'pokey');
ok('B\'s first visit to a seed room seats it on the preset', await until(B2, async () => { const r = await rack(B2); return r.policy === 'seed' && same(r.order, seedPreset); }), JSON.stringify(await rack(B2)));
await drag(B2, '#deck-b > header', '#deck-a');
const b2 = await order(B2);
ok('B moved deck B first in the seed room', b2[0] === 'deck-b', JSON.stringify(b2));
const A2 = await mk(cellar, 'screw');
await until(A2, async () => (await rack(A2)).policy === 'seed');
await A2.waitForTimeout(1500);
ok('A in the seed room keeps the preset — B\'s move is B\'s', same(await order(A2), seedPreset), JSON.stringify(await order(A2)));
ok('A follows pokey by choice', (await rackItem(A2, 'cassette', 'follow pokey')) && (await until(A2, async () => same(await order(A2), b2))), JSON.stringify(await order(A2)));
const seedLine = await A2.evaluate(() => window.__syrup.rack().line);
ok('the rack line says following pokey', seedLine.includes('following pokey'), seedLine);

// ---- offer: minted with a moved desk; a visitor keeps their own until they apply
const A3 = await mk(base, 'screw');
await drag(A3, '#deck-b > header', '#cassette');
const offerPreset = await order(A3);
await say(A3, '/rack mint offer');
await until(A3, async () => (await rack(A3)).policy === 'offer');
const link3 = await A3.evaluate(() => window.__syrup.session().link);
const B3 = await mk(link3, 'pokey');
await until(B3, async () => (await rack(B3)).policy === 'offer');
ok('an offer is not adopted: B keeps its own desk', same(await order(B3), preset), JSON.stringify(await order(B3)));
ok('B applies the room\'s rack by hand', (await rackItem(B3, 'cassette', "apply the room's rack")) && same(await order(B3), offerPreset), JSON.stringify(await order(B3)));
await A.waitForTimeout(2000);
await b.close();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall green');
process.exit(fail.length ? 1 : 0);
