// Context menus (UX-004): right-click a header for the module menu; the
// cassette strip for seek / loop in / loop out / bar 1 at that frame; the
// platter for the groove under the pointer; the crate picker for its verbs.
// Dev: node tests/browser/context.mjs [url] [wav]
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
const labels = () => p.evaluate(() => [...document.querySelectorAll('.menu-pop > .mi .mi-label')].map((e) => e.textContent));
const closed = () => p.evaluate(() => !document.querySelector('.menu-pop'));

// A header's right-click: the module menu at the pointer.
await p.click('#metronome > header', { button: 'right', position: { x: 60, y: 10 } });
await p.waitForSelector('.menu-pop[data-menu="context"]');
const h = await labels();
ok('right-click on a header: the module menu', h[0] === 'lock in place' && h.includes('reset the desk'), JSON.stringify(h));
await p.keyboard.press('Escape');
ok('…closed by Esc', await closed());

// The cassette strip: a frame under the pointer.
const strip = await p.evaluate(() => { const r = document.querySelector('#cassette .cstrip').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
await p.mouse.click(strip.x + strip.w * 0.6, strip.y, { button: 'right' });
await p.waitForSelector('.menu-pop[data-menu="context"]');
const s = await labels();
ok('the cassette strip offers seek / loop in / loop out / bar 1 here', s.includes('seek here') && s.includes('loop in here') && s.includes('loop out here') && s.includes('bar 1 here'), JSON.stringify(s));
await p.click('.menu-pop > .mi:has(.mi-label:text-is("loop in here"))');
await p.waitForTimeout(100);
await p.mouse.click(strip.x + strip.w * 0.8, strip.y, { button: 'right' });
await p.waitForSelector('.menu-pop[data-menu="context"]');
await p.click('.menu-pop > .mi:has(.mi-label:text-is("loop out here"))');
await p.waitForTimeout(150);
const loop = await p.evaluate(() => { const d = window.__syrup.cassette.deck; return { in: d.tape.loop.in, out: d.tape.loop.out, on: document.querySelector('#cassette .cloop').classList.contains('on') }; });
ok('loop in then loop out at two frames: a loop, on', loop.out > loop.in && loop.in > 0 && loop.on, JSON.stringify(loop));
await p.mouse.click(strip.x + strip.w * 0.7, strip.y, { button: 'right' });
await p.waitForSelector('.menu-pop[data-menu="context"]');
await p.click('.menu-pop > .mi:has(.mi-label:text-is("bar 1 here"))');
await p.waitForTimeout(100);
const origin = await p.evaluate(() => JSON.parse(localStorage.getItem('syrup.tempo.v1') ?? '{}').origin);
ok('bar 1 here moves the grid to a frame on the tape', origin > 0, String(origin));

// A record on deck A; right-click the disc: the groove under the pointer.
await p.setInputFiles('#deck-a .file', wav);
await p.waitForFunction(() => { const d = window.__syrup.decks().a; const cl = d && d.tape.clips[0] && d.tape.clips[0][0]; return !!cl && cl.stop - cl.start > 48000 * 5; }, null, { timeout: 30000 });
await p.waitForTimeout(400);
await drive(300);
const disc = await p.evaluate(() => { const r = document.querySelector('#deck-a .disc').getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.width / 2 }; });
const at = { x: disc.cx + disc.r * 0.75, y: disc.cy + disc.r * 0.1 };
const pos0 = await p.evaluate(() => window.__syrup.decks().a.status().pos);
await p.mouse.click(at.x, at.y, { button: 'right' });
await p.waitForSelector('.menu-pop[data-menu="context"]');
const g = await labels();
ok('the platter offers seek / loop in / loop out / cut / forget', g.includes('seek here') && g.includes('loop in here') && g.includes('cut the loop to a plate'), JSON.stringify(g));
await p.click('.menu-pop > .mi:has(.mi-label:text-is("seek here"))');
await drive(200);
const pos1 = await p.evaluate(() => window.__syrup.decks().a.status().pos);
await p.mouse.click(at.x, at.y, { button: 'right' });
await p.waitForSelector('.menu-pop[data-menu="context"]');
await p.click('.menu-pop > .mi:has(.mi-label:text-is("seek here"))');
await drive(200);
const pos2 = await p.evaluate(() => window.__syrup.decks().a.status().pos);
ok('seek here goes to the groove under the pointer, and again to the same groove', pos1 !== pos0 && Math.abs(pos2 - pos1) < 48000 * 0.02, JSON.stringify({ pos0, pos1, pos2 }));
const off = await p.evaluate(() => { const c = document.querySelector('#deck-a .disc'); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 })); return !!document.querySelector('.menu-pop'); });
ok('off the record the deck still offers its menu, seek disabled', off && (await p.evaluate(() => [...document.querySelectorAll('.menu-pop > .mi')].find((b) => b.textContent.startsWith('seek here'))?.disabled === true)));
await p.keyboard.press('Escape');

// The crate picker: the chosen item's verbs.
await p.locator('#crate .picker').scrollIntoViewIfNeeded();
await p.waitForTimeout(100);
const crate = await p.evaluate(() => { const r = document.querySelector('#crate .picker .pick').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await p.mouse.click(crate.x, crate.y, { button: 'right' });
await p.waitForTimeout(150);
const v = await p.evaluate(() => ({ items: [...document.querySelectorAll('.menu-pop > .mi .mi-label')].map((e) => e.textContent), pick: document.querySelector('#crate .picker .pick')?.textContent ?? '' }));
// An empty crate has nothing to offer (the browser keeps its own menu); a plate offers its verbs.
ok('the crate picker offers the chosen plate\'s verbs, or nothing when empty', v.items.length >= 1 || v.pick.includes('empty'), JSON.stringify(v));
await p.keyboard.press('Escape');
await b.close();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall green');
process.exit(fail.length ? 1 : 0);
