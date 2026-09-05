// The tonearm: a record on deck A, the arm view — the pivot drawn whole off
// the disc, the head set down along the arm seeks the record there, the
// camera slider rides the platter, the pivot drags and is remembered.
// Dev: node tests/browser/tonearm.mjs [url] [wav]
import { chromium } from '../../node_modules/playwright-core/index.mjs';
import path from 'node:path';
const url = (process.argv[2] ?? 'http://[::1]:5180/') + '?mode=full';
const wav = process.argv[3] ?? path.resolve('six.wav');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x = '') => { console.log((c ? '  ok ' : 'FAIL '), n, x); if (!c) fail.push(n); };
const c = await b.newContext({ viewport: { width: 1400, height: 1000 }, permissions: ['microphone'] });
const p = await c.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.addInitScript(() => { try { localStorage.setItem('syrup.awake.v1', '2'); localStorage.setItem('syrup.name', 'mango'); localStorage.setItem('syrup.stylus', 'arm'); } catch {} });
await p.goto(url);
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.evaluate(() => window.__syrup.booted);
await p.mouse.click(700, 950);
const drive = async (ms) => { for (let t = 0; t < ms; t += 16) { await p.evaluate(() => window.__syrup.frame(performance.now())); await p.waitForTimeout(16); } };

// A record on deck A: printed at 1×, so six seconds to wait.
await p.setInputFiles('#deck-a .file', wav);
await p.waitForFunction(() => { const d = window.__syrup.decks().a; const cl = d && d.tape.clips[0] && d.tape.clips[0][0]; return !!cl && cl.stop - cl.start > 48000 * 5 && d.status().state !== undefined; }, null, { timeout: 30000 });
await p.waitForTimeout(500);
await drive(400);

// Geometry, as the arm module lays it (no slinky): the head's screen spot.
const geo = await p.evaluate(() => {
  const cv = document.querySelector('#deck-a .disc');
  const rc = cv.getBoundingClientRect();
  const pl = window.__syrup.platters.a;
  const d = window.__syrup.decks().a;
  const cl = d.tape.clips[0][0];
  const st = d.status();
  return { cx: rc.left + rc.width / 2, cy: rc.top + rc.height / 2, r: rc.width / 2, pivot: pl.pivot, stylus: pl.stylus, camera: pl.camera, progress: (st.pos - cl.start) / (cl.stop - cl.start), start: cl.start, len: cl.stop - cl.start };
});
ok('the arm view, with the default pivot', geo.stylus === 'arm' && Math.abs(geo.pivot.d - 1.18) < 1e-9, JSON.stringify(geo.pivot));
const GO = 0.98, GI = 0.36;
const radial = (u) => GO + (GI - GO) * u;
const headAngle = (pv, rad) => { const L = pv.d + 0.04; const cc = (pv.d * pv.d + rad * rad - L * L) / (2 * pv.d * rad); return pv.a - Math.acos(Math.max(-1, Math.min(1, cc))); };
const headAt = (u) => { const rad = radial(u); const th = headAngle(geo.pivot, rad); return { x: geo.cx + Math.cos(th) * rad * geo.r, y: geo.cy + Math.sin(th) * rad * geo.r }; };
const pivotAt = { x: geo.cx + Math.cos(geo.pivot.a) * geo.pivot.d * geo.r, y: geo.cy + Math.sin(geo.pivot.a) * geo.pivot.d * geo.r };

// The pivot is drawn whole: a painted pixel at its spot, off the disc.
const painted = await p.evaluate(({ x, y }) => {
  const cv = document.querySelector('#deck-a .disc');
  const rc = cv.getBoundingClientRect();
  const g = cv.getContext('2d');
  const px = Math.round(((x - rc.left) / rc.width) * cv.width);
  const py = Math.round(((y - rc.top) / rc.height) * cv.height);
  const d = g.getImageData(px - 2, py - 2, 5, 5).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
  return n;
}, pivotAt);
ok('the pivot is painted off the disc, unmasked', painted > 10, String(painted));

// Set the head down further in: the record goes there.
const from = headAt(geo.progress);
const targetU = Math.min(0.9, geo.progress + 0.35);
const to = headAt(targetU);
await p.mouse.move(from.x, from.y);
await p.mouse.down();
for (let i = 1; i <= 12; i++) { await p.mouse.move(from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12); await drive(16); }
await p.mouse.up();
await drive(300);
const after = await p.evaluate(() => { const d = window.__syrup.decks().a; const cl = d.tape.clips[0][0]; return (d.status().pos - cl.start) / (cl.stop - cl.start); });
ok('the head set down seeks the record to that groove', Math.abs(after - targetU) < 0.04, `${after.toFixed(3)} vs ${targetU.toFixed(3)}`);

// The camera slider rides the platter; the value is kept.
await p.evaluate(() => { const i = document.querySelector('#deck-a .camera-in'); i.value = '100'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await drive(300);
const cam = await p.evaluate(() => ({ camera: window.__syrup.platters.a.camera, v: document.querySelector('#deck-a .camera-v').textContent, kept: localStorage.getItem('syrup.camera.deck-a') }));
ok('camera rides the platter, and is kept', cam.camera === 1 && cam.v === '1.00' && cam.kept === '1', JSON.stringify(cam));
await p.evaluate(() => { const i = document.querySelector('#deck-a .camera-in'); i.value = '0'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await drive(200);

// The pivot drags, and is remembered.
await p.mouse.move(pivotAt.x, pivotAt.y);
await p.mouse.down();
await p.mouse.move(pivotAt.x - 60, pivotAt.y + 80, { steps: 8 });
await drive(60);
await p.mouse.up();
await drive(100);
const piv = await p.evaluate(() => ({ p: window.__syrup.platters.a.pivot, kept: localStorage.getItem('syrup.arm.deck-a') }));
ok('the pivot moved by hand and is kept', Math.abs(piv.p.a - geo.pivot.a) > 0.05 && piv.p.d >= 1.06 && !!piv.kept && JSON.parse(piv.kept).d === piv.p.d, JSON.stringify(piv));

await p.locator('#deck-a .table').screenshot({ path: process.env.SHOT ?? 'tonearm.png' });
await b.close();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall green');
process.exit(fail.length ? 1 : 0);
