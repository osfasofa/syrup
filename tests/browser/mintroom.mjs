// A fresh room from the new-link ceremony (UX-006): the policy chosen, this
// desk its preset, minted at boot. Dev: node tests/browser/mintroom.mjs [url]
import { chromium } from '../../node_modules/playwright-core/index.mjs';
const url = (process.argv[2] ?? 'http://[::1]:5180/') + '?mode=full';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x = '') => { console.log((c ? '  ok ' : 'FAIL '), n, x); if (!c) fail.push(n); };
const p = await (await b.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.addInitScript(() => { try { localStorage.setItem('syrup.awake.v1', '2'); localStorage.setItem('syrup.name', 'mango'); } catch {} });
await p.goto(url);
await p.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 20000 });
await p.waitForTimeout(500);
const first = await p.evaluate(() => ({ code: window.__syrup.session().spool.code, r: window.__syrup.rack() }));
ok('a bare boot is unminted: your own desk', !first.r.minted && first.r.policy === null && first.r.source === 'personal', JSON.stringify(first.r));
// move the desk, then mint a fresh room from it
const rect = async (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
const a = await rect('#deck-b > header'); const t = await rect('#metronome');
await p.mouse.move(a.x + 30, a.y + a.h / 2); await p.mouse.down();
for (let i = 1; i <= 10; i++) { await p.mouse.move(a.x + 30 + ((t.x + t.w * 0.15 - a.x - 30) * i) / 10, a.y + a.h / 2 + ((t.y + t.h / 2 - a.y - a.h / 2) * i) / 10); await p.waitForTimeout(20); }
await p.mouse.up(); await p.waitForTimeout(200);
const moved = await p.evaluate(() => window.__syrup.rack().order);
await p.locator('#link-new').scrollIntoViewIfNeeded();
await p.click('#link-new');
await p.waitForSelector('.menu-pop[data-menu="newlink"]');
const chips = await p.evaluate(() => [...document.querySelectorAll('.menu-pop > .mi .mi-label')].map((e) => e.textContent));
ok('new link asks the rack policy', chips.some((c) => c.includes('shared')) && chips.some((c) => c.includes('seed')) && chips.some((c) => c.includes('offer')) && chips.some((c) => c.includes('just a fresh link')), JSON.stringify(chips));
await p.click('.menu-pop > .mi:has(.mi-label:text-is("a fresh room — rack shared"))');
await p.waitForFunction((code) => !!window.__syrup?.session() && window.__syrup.session().spool.code !== code, first.code, { timeout: 25000 });
await p.waitForTimeout(800);
const fresh = await p.evaluate(() => ({ r: window.__syrup.rack(), mint: window.__syrup.session().mint()?.data.rack ?? null, help: window.__syrup.settingsHelp() }));
ok('the fresh room is minted shared, this desk its preset', fresh.mint === 'shared' && fresh.r.policy === 'shared' && JSON.stringify(fresh.r.order) === JSON.stringify(moved), JSON.stringify(fresh));
ok('and says so', fresh.help.includes('minted'), fresh.help);
await p.waitForTimeout(2500);
await b.close();
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall green');
process.exit(fail.length ? 1 : 0);
