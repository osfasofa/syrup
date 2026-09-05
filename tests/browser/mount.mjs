import { chromium } from '../../node_modules/playwright-core/index.mjs';
const BASE = 'https://prometheizz-tapestry.vercel.app/';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };

// ---- the singer fills a room with takes ----
// Seeded for the newborn boot (names and spells via localStorage; no backdoor).
const seed = (p, name, spells) => p.addInitScript(({ name, spells }) => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', name);
    if (spells.length) localStorage.setItem('syrup.spells.v1', JSON.stringify(spells));
  } catch {}
}, { name, spells });
const c1 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['microphone'] });
const p1 = await c1.newPage();
await seed(p1, 'the singer', []);
await p1.goto(BASE);
await p1.waitForFunction(() => !!window.__syrup?.session?.(), null, { timeout: 25000 }).catch(() => {});
await p1.waitForFunction(() => !!window.__syrup, null, { timeout: 25000 });
await p1.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 });
await p1.waitForTimeout(1500);
const xLink = await p1.evaluate(() => window.__syrup.session().link);
const xCode = (/#spool=([^&]+)/.exec(xLink) ?? [])[1] ?? '';
for (let m = 0; m < 2; m++) {
  const tr = await p1.evaluate(() => { const r = document.getElementById('talk').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; });
  await p1.mouse.move(tr.x, tr.y); await p1.mouse.down();
  await p1.waitForFunction(() => document.getElementById('talk').classList.contains('rec'), null, { timeout: 8000 });
  await p1.waitForTimeout(2200);
  await p1.mouse.up();
  await p1.waitForFunction(() => !document.getElementById('memorow').hidden, null, { timeout: 8000 });
  await p1.click('#memo-send');
  for (let i = 0; i < 40; i++) { if (!(await p1.evaluate(() => window.__syrup.pipeline.busy))) break; await p1.waitForTimeout(1000); }
  await p1.waitForTimeout(1500);
}
const sung = await p1.evaluate(() => window.__syrup.session().feed().filter(e => e.kind === 'take').length);
ok('the singer wound two takes', sung === 2, String(sung));
await p1.waitForTimeout(3000);
await p1.evaluate(async () => { try { await window.__syrup.session().spool.leave(); } catch { /* fine */ } });
await p1.waitForTimeout(1500);
await c1.close();

// ---- the dj mounts it on deck A ----
const c2 = await b.newContext({ viewport: { width: 1300, height: 900 } });
const p2 = await c2.newPage();
await seed(p2, 'the dj', ['/world', '/mount']);
await p2.goto(BASE);
await p2.waitForFunction(() => !!window.__syrup, null, { timeout: 25000 });
await p2.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 });
await p2.waitForTimeout(1500);
const say = async (t, ms = 700) => { await p2.fill('#say', t); await p2.press('#say', 'Enter'); await p2.waitForTimeout(ms); };
await say(xLink, 800); // remembered, not entered
await say(`/mount ${xCode} a`, 500);
await p2.waitForFunction(() => window.__syrup.settingsHelp().includes('rides deck A'), null, { timeout: 120000 });
await p2.waitForTimeout(1500);
const deck = await p2.evaluate(() => {
  const d = window.__syrup.decks().a;
  const st = d && typeof d.status === 'function' ? d.status() : null;
  const clip = d?.tape?.clips?.[0] ?? null;
  const recKeys = Object.keys(localStorage).filter(k => k.toLowerCase().includes('record')).map(k => `${k}=${localStorage.getItem(k)}`);
  return {
    clipLen: clip?.length ?? 0,
    loopOn: st?.loopOn ?? false,
    state: st?.state ?? '(none)',
    err: document.getElementById('err')?.textContent ?? '',
    ctxState: window.__syrup.ctx.state,
    help: window.__syrup.settingsHelp(),
    recKeys,
  };
});
console.log('DIAG:', JSON.stringify(deck));
ok('the record rides deck A', deck.clipLen > 0 && deck.loopOn, JSON.stringify({ len: deck.clipLen, loop: deck.loopOn }));
// the platify machinery promotes the mounted record to a PLATE (p:<sha>)
// — the spool's whole life lands in the crate, shareable. The mount
// identity lives in the notice; the deck carries a real record either way.
ok('the deck carries the mounted record', deck.recKeys.length > 0 && (deck.recKeys.some(k => k.includes('s:' + xCode)) || deck.recKeys.some(k => k.includes('p:'))), JSON.stringify(deck.recKeys));
// read-only: the singer's room is untouched
const p3 = await (await b.newContext({})).newPage();
await p3.goto(xLink);
await p3.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 25000 });
await p3.waitForTimeout(6000);
const stillThere = await p3.evaluate(() => window.__syrup.session().feed().filter(e => e.kind === 'take').length);
ok('the spool is untouched — the head only reads', stillThere === 2, String(stillThere));
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
