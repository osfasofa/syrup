// The rack (UX-002): on the desk every header is a grip — drag deck B onto
// the cassette's left and the tree says so; a locked card cannot be lifted;
// locks and the layout survive a reload; reset puts the desk back.
// Dev: node tests/browser/rack.mjs [url]
import { chromium } from '../../node_modules/playwright-core/index.mjs';
const url = (process.argv[2] ?? 'http://[::1]:5180/') + '?mode=full';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x = '') => { console.log((c ? '  ok ' : 'FAIL '), n, x); if (!c) fail.push(n); };
const c = await b.newContext({ viewport: { width: 1500, height: 1000 }, permissions: ['microphone'] });
const p = await c.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.addInitScript(() => { try { localStorage.setItem('syrup.awake.v1', '2'); localStorage.setItem('syrup.name', 'mango'); } catch {} });
await p.goto(url);
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.evaluate(() => window.__syrup.booted);
await p.waitForTimeout(400);

const leaves = () => p.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('syrup.layout.v1') ?? 'null');
  const walk = (n) => (n.kind === 'card' ? [n.id] : n.children.flatMap(walk));
  return st ? { order: walk(st.tree), locked: st.locked ?? [] } : null;
});
const r0 = await p.evaluate(() => ({
  arranging: document.body.classList.contains('arranging'),
  noSwitch: !document.getElementById('arrange'),
  grip: getComputedStyle(document.querySelector('#deck-b > header .grip')).display,
  lock: document.querySelector('#deck-a > header .cardctl .lock')?.textContent,
}));
ok('the desk is always arrangeable: grips shown, no switch', r0.arranging && r0.noSwitch && r0.grip !== 'none' && r0.lock === '🔓', JSON.stringify(r0));

const rect = async (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
const drag = async (fromSel, toSel, fx, fy) => {
  const a = await rect(fromSel);
  const t = await rect(toSel);
  const gx = a.x + Math.min(40, a.w / 2);
  const gy = a.y + a.h / 2;
  await p.mouse.move(gx, gy);
  await p.mouse.down();
  const tx = t.x + t.w * fx;
  const ty = t.y + t.h * fy;
  for (let i = 1; i <= 10; i++) { await p.mouse.move(gx + ((tx - gx) * i) / 10, gy + ((ty - gy) * i) / 10); await p.waitForTimeout(20); }
  await p.waitForTimeout(60);
  await p.mouse.up();
  await p.waitForTimeout(200);
};

await drag('#deck-b > header', '#metronome', 0.15, 0.5);
const l1 = await leaves();
ok('deck B dragged to the metronome\'s left lands there', l1 && l1.order.indexOf('deck-b') === l1.order.indexOf('metronome') - 1 && l1.order[0] === 'deck-a', JSON.stringify(l1));

await p.click('#deck-a > header .cardctl .lock');
await p.waitForTimeout(150);
const l2 = await leaves();
const locked = await p.evaluate(() => document.getElementById('deck-a').classList.contains('locked') && document.querySelector('#deck-a > header .cardctl .lock').textContent === '🔒');
ok('deck A locks', locked && l2.locked.includes('deck-a'), JSON.stringify(l2.locked));
await drag('#deck-a > header', '#xfade', 0.85, 0.5);
const l3 = await leaves();
ok('a locked card does not lift', JSON.stringify(l3.order) === JSON.stringify(l2.order), JSON.stringify(l3.order));
await drag('#xfade > header', '#deck-a', 0.5, 0.5);
const l4 = await leaves();
ok('nothing lands ON a locked card (a swap would move it)', JSON.stringify(l4.order) === JSON.stringify(l2.order), JSON.stringify(l4.order));

await p.reload();
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.evaluate(() => window.__syrup.booted);
await p.waitForTimeout(300);
const l5 = await leaves();
const stillLocked = await p.evaluate(() => document.getElementById('deck-a').classList.contains('locked'));
ok('the rack and the lock survive a reload', stillLocked && JSON.stringify(l5.order) === JSON.stringify(l2.order) && l5.locked.includes('deck-a'), JSON.stringify(l5));

await p.click('#layout-reset');
await p.waitForTimeout(200);
const l6 = await p.evaluate(() => ({ raw: localStorage.getItem('syrup.layout.v1'), locked: document.getElementById('deck-a').classList.contains('locked'), first: document.querySelector('#stage .card')?.id }));
ok('reset puts the desk back, unlocked', l6.raw === null && !l6.locked && l6.first === 'deck-a', JSON.stringify(l6));
await b.close();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall green');
process.exit(fail.length ? 1 : 0);
