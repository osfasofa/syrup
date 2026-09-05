import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
async function hswipe(p, x, y, dx) {
  await p.mouse.move(x, y); await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(x + dx*i/8, y);
  await p.mouse.up();
  await p.waitForTimeout(500);
}
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
const p = await c.newPage();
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
const feed = await p.evaluate(() => { const r = document.getElementById('feed').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; });
ok('basic starts on the chat', await p.evaluate(() => window.__syrup.stage.page()) === 0);
await hswipe(p, feed.x, feed.y, 140);
ok('swiping right at the first page stays put', await p.evaluate(() => window.__syrup.stage.page()) === 0);
await hswipe(p, feed.x, feed.y, -140);
ok('swipe left: chat -> spool', await p.evaluate(() => window.__syrup.stage.page()) === 1);
const list = await p.evaluate(() => { const r = document.getElementById('linkslist').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.bottom - 12 }; });
await hswipe(p, list.x, list.y, -140);
ok('swiping left at the last page stays put', await p.evaluate(() => window.__syrup.stage.page()) === 1);
await p.evaluate(() => window.__syrup.stage.go(0));
await p.waitForTimeout(300);
await p.click('#pagehead .ph-prev');
await p.waitForTimeout(400);
ok('the back arrow clamps at the first page', await p.evaluate(() => window.__syrup.stage.page()) === 0);
await p.evaluate(() => window.__syrup.stage.go(999));
await p.waitForTimeout(300);
ok('an overshot go clamps at the last page', await p.evaluate(() => window.__syrup.stage.page()) === 1);
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
