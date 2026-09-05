import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['microphone'] });
const p = await c.newPage();
await p.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'mango');
  } catch {}
});
await p.goto('http://[::1]:5180/');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1000);
await p.waitForTimeout(400);
const home = await p.evaluate(() => ({
  parent: document.getElementById('console').parentElement.tagName,
  visible: document.getElementById('talk').getBoundingClientRect().height > 10,
}));
ok('basic: the console docks in main', home.parent === 'MAIN' && home.visible, JSON.stringify(home));
// go to the spool page — the console follows
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(500);
const onSpool = await p.evaluate(() => {
  const t = document.getElementById('talk').getBoundingClientRect();
  const s2 = document.getElementById('say').getBoundingClientRect();
  const st = document.getElementById('stage').getBoundingClientRect();
  const talkOffPage = t.width === 0 || t.right <= st.left + 6 || t.left >= st.right - 6;
  const tick = document.getElementById('ticker');
  const g = tick.getContext('2d');
  let painted = 0;
  if (tick.width > 0) { const d = g.getImageData(0, 0, tick.width, tick.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) painted++; }
  return {
    head: document.getElementById('pagehead').textContent,
    talkOffPage,
    sayOn: s2.height > 10,
    presencePainted: painted,
  };
});
ok('spool page: say + presence underhand, talk stays home on the chat', onSpool.head.includes('spool') && onSpool.talkOffPage && onSpool.sayOn && onSpool.presencePainted > 100, JSON.stringify({ p: onSpool.presencePainted, off: onSpool.talkOffPage }));
// commands work FROM the spool page
await p.fill('#say', '/spool depot');
await p.press('#say', 'Enter');
await p.waitForTimeout(500);
const cmd = await p.evaluate(() => window.__syrup.settingsHelp());
ok('commands fire from the spool page', cmd.includes('depot'), cmd);
// and the mic still records — on the chat page, where the talk lives
await p.evaluate(() => window.__syrup.stage.go(0));
await p.waitForTimeout(400);
const tr = await p.evaluate(() => { const r = document.getElementById('talk').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; });
await p.mouse.move(tr.x, tr.y); await p.mouse.down();
await p.waitForFunction(() => document.getElementById('talk').classList.contains('rec'), null, { timeout: 5000 }).catch(() => {});
const rec = await p.evaluate(() => document.getElementById('talk').classList.contains('rec'));
await p.waitForTimeout(1200);
await p.mouse.up();
ok('hold to talk records from the spool page', rec);
await p.waitForFunction(() => !document.getElementById('memorow').hidden, null, { timeout: 5000 }).catch(() => {});
const memoRow = await p.evaluate(() => !document.getElementById('memorow').hidden);
ok('the pending memo follows too', memoRow);
await p.screenshot({ path: 'console-global.png' });
await c.close();
// full mode: the console stays at the session card's foot
const c2 = await b.newContext({ viewport: { width: 1300, height: 900 } });
const p2 = await c2.newPage();
await p2.goto('http://[::1]:5180/?mode=full');
await p2.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p2.waitForTimeout(800);
const full = await p2.evaluate(() => document.getElementById('console').closest('#session') !== null);
ok('full mode keeps the console in the session card', full);
await c2.close();
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
