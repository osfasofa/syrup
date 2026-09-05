// The metronome card: on the desk, quiet by default, doo doo doo at the page's
// tempo once on; with the tape while the cassette moves (slower is lower, and
// the tone droops through a brake and climbs back); one tempo with the
// cassette; a page of its own when paged. Dev: node tests/browser/metronome.mjs
import { chromium } from '../../node_modules/playwright-core/index.mjs';
const url = (process.argv[2] ?? 'http://[::1]:5180/') + '?mode=full';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x = '') => { console.log((c ? '  ok ' : 'FAIL '), n, x); if (!c) fail.push(n); };
const c = await b.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone'] });
const p = await c.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.addInitScript(() => {
  try { localStorage.setItem('syrup.awake.v1', '2'); localStorage.setItem('syrup.name', 'mango'); } catch {}
  window.__tones = [];
  const orig = AudioContext.prototype.createBufferSource;
  AudioContext.prototype.createBufferSource = function () {
    const s = orig.call(this);
    const st = s.start.bind(s);
    const sv = s.playbackRate.setValueAtTime.bind(s.playbackRate);
    s.playbackRate.setValueAtTime = (v, t) => { s.__rate = v; return sv(v, t); };
    s.start = (w) => { window.__tones.push({ when: w, rate: s.__rate ?? s.playbackRate.value, secs: s.buffer ? s.buffer.duration : 0 }); st(w); };
    return s;
  };
});
await p.goto(url);
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.evaluate(() => window.__syrup.booted);
await p.waitForTimeout(800);
const drive = async (ms) => { for (let t = 0; t < ms; t += 16) { await p.evaluate(() => window.__syrup.frame(performance.now())); await p.waitForTimeout(16); } };
await p.mouse.click(700, 450); // the gesture that wakes the audio
await drive(300);

const r1 = await p.evaluate(() => {
  const card = document.getElementById('metronome');
  const rc = card.getBoundingClientRect();
  return { attached: card.isConnected, w: Math.round(rc.width), h: Math.round(rc.height), status: card.querySelector('.status').textContent, bars: card.querySelector('.bars').textContent, counter: card.querySelector('.counter').textContent, probe: window.__syrup.metronome(), ctx: window.__syrup.ctx.state, tones: window.__tones.length, pulseW: card.querySelector('.pulse').width };
});
ok('card on the desk', r1.attached && r1.w > 200 && r1.h > 100, JSON.stringify({ w: r1.w, h: r1.h }));
ok('on its own, quiet, 90 bpm', r1.status.startsWith('on its own') && r1.status.includes('quiet') && r1.counter === '90 bpm', r1.status);
ok('the lamps are drawn', r1.pulseW > 0, String(r1.pulseW));
ok('probe: off, not following', r1.probe.on === false && r1.probe.following === false && Math.abs(r1.probe.speed - 1) < 1e-6, JSON.stringify(r1.probe));
ok('audio awake', r1.ctx === 'running', r1.ctx);
ok('no tone while quiet', r1.tones === 0, String(r1.tones));

await p.click('#metronome .tick');
await drive(2200);
const r2 = await p.evaluate(() => ({ probe: window.__syrup.metronome(), tones: window.__tones.filter((t) => Math.abs(t.secs - 0.16) < 0.01), btn: document.querySelector('#metronome .tick').textContent, status: document.querySelector('#metronome .status').textContent }));
ok('tone on', r2.probe.on && r2.btn === 'doo', r2.btn);
const gaps = r2.tones.slice(1).map((t, i) => t.when - r2.tones[i].when);
ok('doo doo doo: a tone every 2/3 s at 90', r2.tones.length >= 3 && gaps.every((g) => Math.abs(g - 2 / 3) < 0.02), JSON.stringify(gaps.map((g) => g.toFixed(3))));
ok('at 1× the tone plays at its printed pitch', r2.tones.every((t) => Math.abs(t.rate - 1) < 1e-6), JSON.stringify(r2.tones.map((t) => t.rate)));

// The cassette rolls slowed: the metronome follows the tape, slower and lower.
await p.click('#cassette [data-rate="0.85"]');
await p.evaluate(() => { window.__tones = []; window.__syrup.cassette.deck.play(); });
await drive(1800);
const r3 = await p.evaluate(() => ({ probe: window.__syrup.metronome(), status: document.querySelector('#metronome .status').textContent, tones: window.__tones.filter((t) => Math.abs(t.secs - 0.16) < 0.01), speed: window.__syrup.cassette.deck.status().speed }));
ok('with the tape', r3.probe.following && r3.status.startsWith('with the tape'), r3.status);
// The first tone may land in the deck's spin-up (struck low, bending up); the rest ride the tape at 0.85.
const settled = r3.tones.filter((t) => t.rate > 0.5);
ok('slower is lower: 0.85× on a 45→33 tape', Math.abs(r3.probe.speed - 0.85) < 0.02 && settled.length >= 2 && settled.every((t) => Math.abs(t.rate - 0.85) < 0.02) && r3.tones.every((t) => t.rate >= 0.15), JSON.stringify({ speed: r3.probe.speed, deck: r3.speed, rates: r3.tones.map((t) => +t.rate.toFixed(3)) }));

await p.evaluate(() => { window.__tones = []; window.__syrup.cassette.deck.stop(); });
await drive(3000);
const r4 = await p.evaluate(() => ({ probe: window.__syrup.metronome(), status: document.querySelector('#metronome .status').textContent }));
ok('stopped: on its own again, back at 90', !r4.probe.following && Math.abs(r4.probe.bpm - 90) < 0.5, r4.status);
const r4b = await p.evaluate(() => window.__tones.filter((t) => Math.abs(t.secs - 0.16) < 0.01).map((t) => +t.rate.toFixed(3)));
ok('through the brake and the spin-up the tone droops and climbs back', r4b.length >= 3 && r4b.some((r) => r < 0.8) && Math.abs(r4b[r4b.length - 1] - 1) < 0.02, JSON.stringify(r4b));

// A bpm change here is the page's: the cassette shows it too.
await p.click('#metronome .bpm-up');
await drive(1500);
const r5 = await p.evaluate(() => ({ probe: window.__syrup.metronome(), cassette: document.querySelector('#cassette .bpm').value, mine: document.querySelector('#metronome .bpm').value }));
ok('one tempo: 91 on both cards, the motor settled', r5.cassette === '91' && r5.mine === '91' && Math.abs(r5.probe.bpm - 91) < 0.2, JSON.stringify(r5));
await p.click('#metronome .bpm-down');

// Paged: its own page.
await p.evaluate(() => window.__syrup.stage.paged(true));
await p.waitForTimeout(300);
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(500);
const r6 = await p.evaluate(() => document.getElementById('pagehead').querySelector('.ph-name').textContent);
ok('a page of its own on a phone', r6 === 'metronome', r6);
await p.evaluate(() => window.__syrup.stage.paged(false));
await p.waitForTimeout(400);
await p.locator('#metronome').screenshot({ path: process.env.SHOT ?? 'metronome.png' });
await b.close();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall green');
process.exit(fail.length ? 1 : 0);
