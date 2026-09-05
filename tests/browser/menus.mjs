// The module menu bar (UX-003): every card wears `module` (and `settings`
// where its face has rows); the settings menu is the face read as menus —
// picking `arm` under `look` switches the platter; a slider item moves the
// row's own range; the module menu locks; Esc and an outside press close it.
// Dev: node tests/browser/menus.mjs [url]
import { chromium } from '../../node_modules/playwright-core/index.mjs';
const url = (process.argv[2] ?? 'http://[::1]:5180/') + '?mode=full';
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
await p.waitForTimeout(400);

const bars = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#stage .card')].map((c) => [c.id, [...c.querySelectorAll(':scope > header .menubar .mb')].map((m) => m.textContent)])));
const dockBars = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#dock .card')].map((c) => [c.id, [...c.querySelectorAll(':scope > header .menubar .mb')].map((m) => m.textContent)])));
ok('every card on the desk wears the bar, and the console\'s too', Object.values(bars).every((m) => m[0] === 'module') && bars['deck-a']?.[1] === 'settings' && bars['xfade']?.length === 1 && dockBars['cassette']?.[1] === 'settings' && dockBars['microphone']?.[0] === 'module', JSON.stringify({ bars, dockBars }));

// settings → look → arm
await p.click('#deck-a > header .menubar .mb[data-menu="settings"]');
await p.waitForSelector('.menu-pop[data-menu="settings"]');
const subs = await p.evaluate(() => [...document.querySelectorAll('.menu-pop .mi-sub .mi-label')].map((e) => e.textContent));
ok('the deck\'s rows read as submenus', subs.includes('look') && subs.includes('camera') && subs.includes('rate') && !subs.includes('chops') && !subs.includes('loops'), JSON.stringify(subs));
await p.click('.menu-pop .mi-sub:has(.mi-label:text-is("look"))');
await p.waitForTimeout(100);
const before = await p.evaluate(() => window.__syrup.platters.a.stylus);
await p.click('.menu-pop .mi-inner .mi:has(.mi-label:text-is("stylus rides"))');
await p.waitForTimeout(150);
const r1 = await p.evaluate(() => ({ stylus: window.__syrup.platters.a.stylus, stillOpen: !!document.querySelector('.menu-pop'), lit: !!document.querySelector('.menu-pop .mi-inner .mi.on') }));
ok('picking the stylus item switches the platter and the toggle stays open, lit', before === 'ride' && r1.stylus === 'arm' && r1.stillOpen && r1.lit, JSON.stringify(r1));

// the camera slider item moves the face's own slider
await p.click('.menu-pop .mi-sub:has(.mi-label:text-is("camera"))');
await p.waitForTimeout(100);
await p.evaluate(() => { const r = document.querySelector('.menu-pop .mi-slider .mi-range'); r.value = '60'; r.dispatchEvent(new Event('input', { bubbles: true })); });
await p.waitForTimeout(100);
const r2 = await p.evaluate(() => ({ camera: window.__syrup.platters.a.camera, face: document.querySelector('#deck-a .camera-in').value, shown: document.querySelector('.menu-pop .mi-slider .mi-value').textContent }));
ok('a slider item drives the face\'s range', Math.abs(r2.camera - 0.6) < 1e-9 && r2.face === '60' && r2.shown === '60', JSON.stringify(r2));

// Esc closes; an outside press closes; the module menu locks
await p.keyboard.press('Escape');
await p.waitForTimeout(80);
ok('Esc closes the list', await p.evaluate(() => !document.querySelector('.menu-pop')));
await p.click('#deck-a > header .menubar .mb[data-menu="module"]');
await p.waitForSelector('.menu-pop[data-menu="module"]');
const items = await p.evaluate(() => [...document.querySelectorAll('.menu-pop > .mi .mi-label')].map((e) => e.textContent));
ok('the module menu: lock, minimise, hide, moves, reset', items[0] === 'lock in place' && items.includes('minimised') && items.includes('hide') && items.some((t) => t.startsWith('move after')) && items.includes('reset the desk'), JSON.stringify(items));
await p.click('.menu-pop > .mi:has(.mi-label:text-is("lock in place"))');
await p.waitForTimeout(150);
const r3 = await p.evaluate(() => ({ locked: document.getElementById('deck-a').classList.contains('locked'), label: document.querySelector('.menu-pop > .mi.on .mi-label')?.textContent }));
ok('lock from the menu locks the card', r3.locked && r3.label === 'lock in place', JSON.stringify(r3));
await p.mouse.click(750, 980);
await p.waitForTimeout(80);
ok('a press outside closes it', await p.evaluate(() => !document.querySelector('.menu-pop')));
await p.locator('#cassette > header').screenshot({ path: process.env.SHOT ?? 'menus.png' });
await b.close();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall green');
process.exit(fail.length ? 1 : 0);
