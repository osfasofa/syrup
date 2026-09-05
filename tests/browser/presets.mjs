// Presets as things (UX-006f): a rack kept in the satchel, offered to a
// room, kept and applied by a visitor, applied back by name.
// Dev: node tests/browser/presets.mjs [url]
import { chromium } from '../../node_modules/playwright-core/index.mjs';
const base = process.argv[2] ?? 'http://[::1]:5180/';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x = '') => { console.log((c ? '  ok ' : 'FAIL '), n, x); if (!c) fail.push(n); };
const mk = async (url, name) => {
  const p = await (await b.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', name, e.message));
  await p.addInitScript((n) => { try { localStorage.setItem('syrup.awake.v1', '2'); localStorage.setItem('syrup.name', n); } catch {} }, name);
  await p.goto(url.includes('#') ? url.replace('#', '?mode=full#') : url + '?mode=full');
  await p.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 20000 });
  await p.waitForTimeout(600);
  return p;
};
const order = (p) => p.evaluate(() => window.__syrup.rack().order);
const presets = (p) => p.evaluate(() => window.__syrup.presets());
const say = async (p, text) => { await p.fill('#say', text); await p.press('#say', 'Enter'); await p.waitForTimeout(300); };
const until = async (p, fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await p.waitForTimeout(400); } return false; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const drag = async (p, fromSel, toSel, fx = 0.15) => {
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(80);
  const rect = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
  const a = await rect(fromSel); const t = await rect(toSel);
  const gx = a.x + Math.min(40, a.w / 2); const gy = a.y + a.h / 2;
  await p.mouse.move(gx, gy); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(gx + ((t.x + t.w * fx - gx) * i) / 10, gy + ((t.y + t.h / 2 - gy) * i) / 10); await p.waitForTimeout(20); }
  await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(250);
};
const A = await mk(base, 'screw');
const before = await order(A);
await drag(A, '#deck-b > header', '#metronome');
const mine = await order(A);
await say(A, '/rack keep my desk');
ok('A keeps the rack in the satchel', await until(A, async () => (await presets(A)).satchel.includes('my desk')), JSON.stringify(await presets(A)));
await say(A, '/rack keep my desk');
const twice = await A.evaluate(() => window.__syrup.settingsHelp());
ok('keeping the same rack again is refused kindly', twice.includes('already'), twice);
await say(A, '/rack offer my desk');
ok('the offer lies in the room', (await presets(A)).room.includes('my desk'), JSON.stringify(await presets(A)));
const link = await A.evaluate(() => window.__syrup.session().link);
const B = await mk(link, 'pokey');
ok('B sees the offer in the chat with apply and keep', await until(B, async () => B.evaluate(() => { const li = [...document.querySelectorAll('#feed li')].find((l) => l.textContent.includes('my desk')); return !!li && !!li.querySelector('.chip') && li.textContent.includes('🗄') && [...li.querySelectorAll('.chip')].some((c) => c.textContent === 'keep'); })));
ok('B\'s own desk is untouched by the offer', same(await order(B), before), JSON.stringify(await order(B)));
await B.evaluate(() => { const li = [...document.querySelectorAll('#feed li')].find((l) => l.textContent.includes('my desk')); [...li.querySelectorAll('.chip')].find((c) => c.textContent === 'keep').click(); });
ok('B keeps it in its satchel', await until(B, async () => (await presets(B)).satchel.includes('my desk')), JSON.stringify(await presets(B)));
ok('…and the row says so', await until(B, async () => B.evaluate(() => { const li = [...document.querySelectorAll('#feed li')].find((l) => l.textContent.includes('my desk')); return !!li && li.textContent.includes('in your satchel'); })));
await B.evaluate(() => { const li = [...document.querySelectorAll('#feed li')].find((l) => l.textContent.includes('my desk')); [...li.querySelectorAll('.chip')].find((c) => c.textContent === 'apply').click(); });
await B.waitForTimeout(300);
ok('B applies it: the desk matches A\'s', same(await order(B), mine), JSON.stringify(await order(B)));
await A.click('#layout-reset');
await A.waitForTimeout(300);
ok('A reset the desk', same(await order(A), before));
await say(A, '/rack apply my');
ok('A applies it back by a prefix of its name', same(await order(A), mine), JSON.stringify(await order(A)));
await say(A, '/rack presets');
const listed = await A.evaluate(() => window.__syrup.settingsHelp());
ok('/rack presets lists here and the satchel', listed.includes('racks here: my desk') && listed.includes('satchel: my desk'), listed);
await A.fill('#say', '/rack ap');
await A.evaluate(() => document.getElementById('say').dispatchEvent(new Event('input')));
await A.waitForTimeout(150);
const hints = await A.evaluate(() => [...document.querySelectorAll('#sayhints button')].map((x) => x.textContent));
ok('/rack completes its subcommands', hints.includes('apply'), JSON.stringify(hints));
await A.waitForTimeout(1500);
await b.close();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall green');
process.exit(fail.length ? 1 : 0);
