import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };

// 1. fresh phone: basic by default, two pages
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
const p = await c.newPage();
await p.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'mango');
  } catch {}
});
await p.goto('https://prometheizz-tapestry.vercel.app/');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1000);
const r = await p.evaluate(() => {
  const pages = [...document.querySelectorAll('#stage .pages > *')];
  return {
    basic: document.body.classList.contains('basic'),
    paged: document.body.classList.contains('paged'),
    pages: pages.map(e => e.id || e.tagName),
    spindles: getComputedStyle(document.getElementById('spindles')).display,
    ttickler: getComputedStyle(document.getElementById('ttickler')).display,
    arrange: getComputedStyle(document.querySelector('footer .arrange')).display,
    holdToTalk: !!document.getElementById('session') && /hold to talk|stamp your name/.test(document.getElementById('session').textContent),
    linksDeskOpen: !document.getElementById('linksdesk').hidden,
    toggleLabel: document.getElementById('mode-toggle').textContent,
    onSession: window.__syrup.stage.page() === 0,
  };
});
ok('fresh phone opens basic + paged', r.basic && r.paged);
ok('exactly two pages: session then links/settings', r.pages.length === 2 && r.pages[0] === 'session' && r.pages[1] === 'FOOTER', JSON.stringify(r.pages));
ok('lands on the session chat with hold-to-talk', r.onSession && r.holdToTalk);
ok('no spindles, no tape ticker, no arranging', r.spindles === 'none' && r.ttickler === 'none' && r.arrange === 'none');
ok('links desk open on the settings page, toggle offers the whole instrument', r.linksDeskOpen && r.toggleLabel === 'the whole instrument');
await p.screenshot({ path: 'basic-session.png' });
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(400);
await p.screenshot({ path: 'basic-links.png' });

// 2. the toggle flips to full and sticks
await p.evaluate(() => document.getElementById('mode-toggle').click());
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(800);
const full = await p.evaluate(() => ({
  basic: document.body.classList.contains('basic'),
  pages: document.querySelectorAll('#stage .pages > *').length,
}));
ok('toggle wakes the whole instrument (sticks)', !full.basic && full.pages > 3, JSON.stringify(full));
await c.close();

// 3. desktop fresh: basic forces the phone-width column
const c2 = await b.newContext({ viewport: { width: 1300, height: 900 } });
const p2 = await c2.newPage();
await p2.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'mango');
  } catch {}
});
await p2.goto('https://prometheizz-tapestry.vercel.app/');
await p2.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p2.waitForTimeout(800);
const d = await p2.evaluate(() => ({
  basic: document.body.classList.contains('basic'),
  paged: document.body.classList.contains('paged'),
  mainW: Math.round(document.querySelector('main').getBoundingClientRect().width),
  barW: Math.round(document.getElementById('ticklerbar').getBoundingClientRect().width),
}));
ok('desktop basic is the full-width studio', d.basic && d.paged && d.mainW >= 1290 && d.barW >= 1290, JSON.stringify(d));
await p2.screenshot({ path: 'basic-desktop.png' });
await c2.close();

// 4. ?mode=full on a fresh browser: the whole desk
const c3 = await b.newContext({ viewport: { width: 1300, height: 900 } });
const p3 = await c3.newPage();
await p3.goto('https://prometheizz-tapestry.vercel.app/?mode=full');
await p3.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p3.waitForTimeout(800);
const f = await p3.evaluate(() => ({
  basic: document.body.classList.contains('basic'),
  paged: document.body.classList.contains('paged'),
  deckA: !!document.querySelector('#stage #deck-a'),
  spindles: getComputedStyle(document.getElementById('spindles')).display,
}));
ok('?mode=full opens the whole desk', !f.basic && !f.paged && f.deckA && f.spindles === 'grid', JSON.stringify(f));
await c3.close();
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
