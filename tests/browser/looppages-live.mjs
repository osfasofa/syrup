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
// basic: two pages, infinite both ways
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
const p = await c.newPage();
await p.goto('https://prometheizz.vercel.app/?mode=basic');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1000);
const feed = await p.evaluate(() => { const r = document.getElementById('feed').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; });
ok('basic starts on the chat', await p.evaluate(() => window.__syrup.stage.page()) === 0);
await hswipe(p, feed.x, feed.y, -140);
ok('swipe left: chat -> spool', await p.evaluate(() => window.__syrup.stage.page()) === 1);
const list = await p.evaluate(() => { const r = document.getElementById('linkslist').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.bottom - 12 }; });
await hswipe(p, list.x, list.y, -140);
ok('swipe left again: spool LOOPS to chat', await p.evaluate(() => window.__syrup.stage.page()) === 0);
const canon = await p.evaluate(() => document.querySelector('#stage .pages').children[0].id);
ok('the strip rebuilds canonical after the wrap', canon === 'session', canon);
await hswipe(p, feed.x, feed.y, 140);
ok('swipe right: chat LOOPS back to spool', await p.evaluate(() => window.__syrup.stage.page()) === 1);
// pagehead arrows wrap too
await p.evaluate(() => window.__syrup.stage.go(0));
await p.waitForTimeout(300);
await p.click('#pagehead .ph-prev');
await p.waitForTimeout(500);
ok('the pagehead arrow wraps backwards', await p.evaluate(() => window.__syrup.stage.page()) === 1);
await c.close();
// full paged mode: many pages, same loop
const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
const p2 = await c2.newPage();
await p2.goto('https://prometheizz.vercel.app/?mode=full');
await p2.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p2.waitForTimeout(1000);
const n = await p2.evaluate(() => document.querySelectorAll('#stage .pages > *').length);
await p2.evaluate(() => window.__syrup.stage.go(999));
await p2.waitForTimeout(300);
const last = await p2.evaluate(() => window.__syrup.stage.page());
await p2.evaluate((i) => window.__syrup.stage.go(i + 1), last);
await p2.waitForTimeout(600);
const wrapped = await p2.evaluate(() => window.__syrup.stage.page());
ok(`full mode wraps too (${n} pages)`, last === n - 1 && wrapped === 0, `${last} -> ${wrapped}`);
await c2.close();
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
