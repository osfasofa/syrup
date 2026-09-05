import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };

// desktop basic: a centred phone frame
const c = await b.newContext({ viewport: { width: 2000, height: 1200 } });
const p = await c.newPage();
await p.goto('https://prometheizz.vercel.app/?mode=basic');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1000);
const r = await p.evaluate(() => {
  const m = document.querySelector('main').getBoundingClientRect();
  const bar = document.getElementById('ticklerbar').getBoundingClientRect();
  const cs = getComputedStyle(document.querySelector('main'));
  return {
    mainCenterOff: Math.abs((m.left + m.right) / 2 - innerWidth / 2),
    barCenterOff: Math.abs((bar.left + bar.right) / 2 - innerWidth / 2),
    mainW: Math.round(m.width), barW: Math.round(bar.width),
    framed: cs.borderLeftWidth !== '0px' && cs.borderTopLeftRadius !== '0px',
  };
});
ok('desktop basic: column centred', r.mainCenterOff <= 2 && r.barCenterOff <= 2, JSON.stringify(r));
ok('phone-width frame, bar matches', r.mainW === 420 && r.barW === 420 && r.framed);

// no bleed: on the settings page, the session page ends exactly at the edge
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(400);
const bleed = await p.evaluate(() => {
  const st = document.getElementById('stage').getBoundingClientRect();
  const sess = document.getElementById('session').getBoundingClientRect();
  const t = document.querySelector('#stage .pages').style.transform;
  const clipped = getComputedStyle(document.getElementById('stage')).overflow === 'hidden';
  return { over: sess.right - st.left, transform: t, intPx: /translateX\(-?\d+px\)/.test(t), clipped };
});
ok('no bleed-over from the neighbouring page', bleed.over <= 0.5 && bleed.intPx && bleed.clipped, JSON.stringify(bleed));
await p.screenshot({ path: 'basic-center.png' });
await c.close();

// the phone stays full-bleed, no frame
const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
const p2 = await c2.newPage();
await p2.goto('https://prometheizz.vercel.app/?mode=basic');
await p2.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p2.waitForTimeout(800);
const ph = await p2.evaluate(() => ({
  w: Math.round(document.querySelector('main').getBoundingClientRect().width),
  border: getComputedStyle(document.querySelector('main')).borderLeftWidth,
}));
ok('phone stays full-bleed, unframed', ph.w === 390 && ph.border === '0px', JSON.stringify(ph));
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
