// The console (UX-007): the floor comes in on in 1 and rides the send; a
// switch takes it off; the mic (a fake tone in headless Chrome) records onto
// the cassette when its pin is on and not when it is off; in 2 has no send.
// Dev: node tests/browser/console.mjs [url] [wav]
import { chromium } from '../../node_modules/playwright-core/index.mjs';
import path from 'node:path';
const url = (process.argv[2] ?? 'http://[::1]:5180/') + '?mode=full';
const wav = process.argv[3] ?? path.resolve('six.wav');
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
await p.mouse.click(750, 980);
await p.waitForTimeout(300);
const drive = async (ms) => { for (let t = 0; t < ms; t += 16) { await p.evaluate(() => window.__syrup.frame(performance.now())); await p.waitForTimeout(16); } };
const peakOver = async (ms) => { let m = 0; const t0 = Date.now(); while (Date.now() - t0 < ms) { m = Math.max(m, await p.evaluate(() => window.__syrup.sources.sendPeak())); await p.evaluate(() => window.__syrup.frame(performance.now())); await p.waitForTimeout(40); } return m; };

const face = await p.evaluate(() => ({ h2: document.querySelector('#cassette > header h2').textContent, pins: [...document.querySelectorAll('#dock .pt')].map((b2) => `${b2.dataset.in}:${b2.dataset.to}${b2.classList.contains('on') ? '*' : ''}`), noHear: !document.getElementById('hear'), welds: [...document.querySelectorAll('#dock .weld')].filter((w) => w.textContent.trim()).length, meters: document.querySelectorAll('#dock .dockboard .lv[data-lv]').length }));
const micCard = await p.evaluate(() => ({ card: !!document.getElementById('microphone')?.isConnected, micIn: !!document.querySelector('#microphone #mic'), inDock: !!document.querySelector('#dock #microphone') && !!document.querySelector('#dock #cassette') && !!document.querySelector('#dock #listener') && !!document.querySelector('#dock #crate'), boardInDock: !!document.querySelector('#dock .dockboard .board'), boardMic: document.querySelector('#dock .board .bn')?.textContent.trim(), welded: [...document.querySelectorAll('#dock .card')].every((c) => c.classList.contains('welded')), onDesk: !document.querySelector('#stage #cassette') }));
ok('the console is the dock: mic, cassette, listener and crate welded in it, the board under its name', micCard.card && micCard.micIn && micCard.inDock && micCard.boardInDock && micCard.boardMic === 'mic' && micCard.welded && micCard.onDesk, JSON.stringify(micCard));
ok('the cassette card, in the console rack, wears the board: seven pins at their defaults, five welds, five meters', face.h2 === 'CASSETTE' && face.pins.join(' ') === 'mic:record* mic:hear mic:send* in1:record* in1:send* in2:record* in2:hear' && face.noHear && face.welds === 5 && face.meters === 5, JSON.stringify(face));

// The floor on the send: a record on deck A, playing.
await p.setInputFiles('#deck-a .file', wav);
await p.waitForFunction(() => { const d = window.__syrup.decks().a; const cl = d && d.tape.clips[0] && d.tape.clips[0][0]; return !!cl && cl.stop - cl.start > 48000 * 5; }, null, { timeout: 30000 });
await p.waitForTimeout(300);
await p.evaluate(() => { const d = window.__syrup.decks().a; d.seek(0); d.play(); });
await drive(600);
const quiet0 = await peakOver(400);
const sendOn = await peakOver(800);
ok('the floor rides the send', sendOn > 0.02, `peak ${sendOn.toFixed(3)} (warm-up ${quiet0.toFixed(3)})`);
// The test record swells and dips, so a meter is read as a peak over a moment.
const rows = { in1: 0, in2: 0, bar: 0 };
for (let i = 0; i < 20; i++) {
  const r = await p.evaluate(() => ({ in1: window.__syrup.sources.peak('in1'), in2: window.__syrup.sources.peak('in2'), bar: parseInt(document.querySelector('#dock .lv[data-lv="in1"] > div').style.width || '0', 10) }));
  rows.in1 = Math.max(rows.in1, r.in1); rows.in2 = Math.max(rows.in2, r.in2); rows.bar = Math.max(rows.bar, r.bar);
  await p.evaluate(() => window.__syrup.frame(performance.now())); await p.waitForTimeout(40);
}
ok('the board meters in 1 while the floor plays, and in 2 stays still', rows.in1 > 0.02 && rows.in2 < 0.001 && rows.bar > 0, JSON.stringify(rows));
await p.click('#dock .pt[data-in="in1"][data-to="send"]');
await drive(300);
const sendOff = await peakOver(600);
ok('in 1 · send off takes the floor off the send', sendOff < 0.005, `peak ${sendOff.toFixed(4)}`);
await p.click('#dock .pt[data-in="in1"][data-to="send"]');
await p.evaluate(() => window.__syrup.decks().a.stop());
await drive(600);

// The mic onto the cassette: the fake device is a tone.
await p.click('#mic');
await p.waitForFunction(() => window.__syrup.sources.micOn, null, { timeout: 10000 });
await drive(400);
// Headless Chrome's fake microphone is a faint tone: present is what counts.
const inPeak = await p.evaluate(() => window.__syrup.cassette.deck.status().inPeak);
await p.click('#dock .pt[data-in="mic"][data-to="record"]');
await drive(500);
const inPeakOff = await p.evaluate(() => window.__syrup.cassette.deck.status().inPeak);
ok('the mic reaches the record head with its rec pin on', inPeak > 1e-4, String(inPeak));
ok('…and not with it off', inPeakOff < inPeak / 10, String(inPeakOff));
const rule = await p.evaluate(() => { const s = window.__syrup.sources; s.setPin('in2', 'send', true); return { in2send: s.pin('in2', 'send'), in1hear: s.pin('in1', 'hear'), patch: s.patch }; });
ok('in 2 is never sent; the floor is always heard (welded pins)', rule.in2send === false && rule.in1hear === false && rule.patch.in2.send === undefined, JSON.stringify(rule));
// The dock folds to a strip and comes back; a welded card never lifts and never hides.
await p.click('#dock-fold');
await p.waitForTimeout(150);
const folded = await p.evaluate(() => ({ folded: document.body.classList.contains('dock-folded'), strip: getComputedStyle(document.querySelector('#dock .dockstrip')).display !== 'none', cards: getComputedStyle(document.querySelector('#dock .dockcards')).display === 'none', kept: JSON.parse(localStorage.getItem('syrup.dock.v1') ?? '{}').folded }));
ok('the console folds to a strip, and remembers', folded.folded && folded.strip && folded.cards && folded.kept === true, JSON.stringify(folded));
await p.click('#dock .ds-open');
await p.waitForTimeout(150);
ok('…and opens again', await p.evaluate(() => !document.body.classList.contains('dock-folded')));
const before = await p.evaluate(() => window.__syrup.rack().order);
const hr = await p.evaluate(() => { const r = document.querySelector('#cassette > header').getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; });
await p.mouse.move(hr.x, hr.y); await p.mouse.down(); await p.mouse.move(hr.x - 300, hr.y + 100, { steps: 8 }); await p.waitForTimeout(80);
const lifted = await p.evaluate(() => !!document.querySelector('.card.lifting'));
await p.mouse.up(); await p.waitForTimeout(150);
const after = await p.evaluate(() => ({ order: window.__syrup.rack().order, hideShown: getComputedStyle(document.querySelector('#cassette > header .cardctl .hide')).display, stillDocked: !!document.querySelector('#dock #cassette') }));
ok('a welded card never lifts, never hides, never leaves the console', !lifted && JSON.stringify(after.order) === JSON.stringify(before) && after.hideShown === 'none' && after.stillDocked, JSON.stringify(after));
await b.close();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall green');
process.exit(fail.length ? 1 : 0);
