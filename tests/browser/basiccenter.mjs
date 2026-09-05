import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };

// wide screen: the studio — panels across the full width
const c = await b.newContext({ viewport: { width: 2000, height: 1200 } });
const p = await c.newPage();
await p.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'mango');
  } catch {}
});
await p.goto(process.argv[2] ?? 'http://[::1]:5180/');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.waitForTimeout(1000);
const r = await p.evaluate(() => {
  const m = document.querySelector('main').getBoundingClientRect();
  const pages = document.querySelector('#stage .pages');
  const kids = [...pages.children].map(k => { const b2 = k.getBoundingClientRect(); return { id: k.id || k.tagName, x: Math.round(b2.left), top: Math.round(b2.top), w: Math.round(b2.width) }; });
  return {
    mainW: Math.round(m.width),
    display: getComputedStyle(pages).display,
    transform: getComputedStyle(pages).transform,
    kids,
    headerShown: getComputedStyle(document.querySelector('.session-box > header')).display !== 'none',
    pagehead: getComputedStyle(document.getElementById('pagehead')).display,
  };
});
ok('the studio grows to the full width', r.mainW >= 1990, String(r.mainW));
ok('pages stand side by side as panels', r.display === 'grid' && r.kids.length >= 2 && r.kids[0].x < r.kids[1].x && r.kids[0].top === r.kids[1].top, JSON.stringify(r.kids));
ok('no strip transform, no pagehead, headers back on', (r.transform === 'none' || r.transform === 'matrix(1, 0, 0, 1, 0, 0)') && r.pagehead === 'none' && r.headerShown, r.transform);
// learn the word: the world joins as a third panel with a tall tapestry
await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 20000 });
await p.fill('#say', 'xyzzy');
await p.press('#say', 'Enter');
await p.waitForTimeout(1200);
const w3 = await p.evaluate(() => ({
  panels: document.querySelectorAll('#stage .pages > *').length,
  world: !!document.querySelector('#stage .pages > #worldview'),
  tapestryH: Math.round(document.getElementById('tapestry').getBoundingClientRect().height),
}));
ok('the world joins as a third panel, tapestry breathing tall', w3.panels === 3 && w3.world && w3.tapestryH >= 250, JSON.stringify(w3));
await p.screenshot({ path: 'studio.png' });
await c.close();

// the phone keeps its strip untouched
const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
const p2 = await c2.newPage();
await p2.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'mango');
  } catch {}
});
await p2.goto(process.argv[2] ?? 'http://[::1]:5180/');
await p2.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p2.waitForTimeout(800);
const ph = await p2.evaluate(() => ({
  display: getComputedStyle(document.querySelector('#stage .pages')).display,
  mainW: Math.round(document.querySelector('main').getBoundingClientRect().width),
  pagehead: getComputedStyle(document.getElementById('pagehead')).display,
}));
ok('the phone keeps its strip', ph.display === 'flex' && ph.mainW === 390 && ph.pagehead !== 'none', JSON.stringify(ph));
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
