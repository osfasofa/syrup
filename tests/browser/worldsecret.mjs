import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
await p.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'mango');
  } catch {}
});
await p.goto(process.argv[2] ?? 'http://[::1]:5180/');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1000);
await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 15000 });
// the secret is a secret: untabbable, unknown, two pages
await p.fill('#say', '/');
await p.evaluate(() => document.getElementById('say').dispatchEvent(new Event('input')));
await p.waitForTimeout(150);
const before = await p.evaluate(() => ({
  chips: [...document.querySelectorAll('#sayhints button')].map(b2 => b2.textContent),
  pages: document.querySelectorAll('#stage .pages > *').length,
}));
ok('the spell is untabbable before it is learned', !before.chips.includes('/world') && before.pages === 2, JSON.stringify(before.chips));
await p.fill('#say', '/world');
await p.press('#say', 'Enter');
await p.waitForTimeout(300);
const denied = await p.evaluate(() => window.__syrup.settingsHelp());
ok('the spell answers as unknown before it is learned', denied.includes('no /world here'), denied);
// speak the word of power
await p.fill('#say', 'xyzzy');
await p.press('#say', 'Enter');
await p.waitForTimeout(700);
const learned = await p.evaluate(() => ({
  help: window.__syrup.settingsHelp(),
  pages: document.querySelectorAll('#stage .pages > *').length,
}));
ok('speaking xyzzy teaches /world', learned.help.includes('you learned /world') && learned.pages === 3, JSON.stringify(learned));
await p.fill('#say', '/');
await p.evaluate(() => document.getElementById('say').dispatchEvent(new Event('input')));
await p.waitForTimeout(150);
const after = await p.evaluate(() => [...document.querySelectorAll('#sayhints button')].map(b2 => b2.textContent));
ok('the learned spell joins the tab vocabulary', after.includes('/world'), JSON.stringify(after));
// /world walks to the world page; the tree shows room + ring
await p.fill('#say', '/world');
await p.press('#say', 'Enter');
await p.waitForTimeout(600);
const world = await p.evaluate(() => ({
  head: document.getElementById('pagehead').textContent,
  rows: [...document.querySelectorAll('#doorlist li')].map(li => li.textContent.slice(0, 30)),
}));
ok('/world walks to the world', world.head.includes('world'), world.head.slice(0, 40));
ok('the tree shows the room and the key ring', world.rows.some(r => r.includes('●')) && world.rows.some(r => r.includes('key ring')), JSON.stringify(world.rows).slice(0, 120));
// a door shared in chat appears in the world at its grade
const link = await p.evaluate(() => window.__syrup.session().link);
await p.evaluate(() => window.__syrup.stage.go(0));
const code = (/#spool=([^&]+)/.exec(link) ?? [])[1] ?? '';
const phantom = link.replace(code, 'phantom-attic-000');
await p.fill('#say', `the parlor door ${phantom}`);
await p.press('#say', 'Enter');
await p.waitForTimeout(300);
await p.evaluate(() => { [...document.querySelectorAll('#sayhints button')][1].click(); });
await p.waitForTimeout(600);
await p.fill('#say', '/world');
await p.press('#say', 'Enter');
await p.waitForTimeout(500);
const door = await p.evaluate(() => {
  const li = [...document.querySelectorAll('#doorlist li')].find(l => l.textContent.includes('the parlor door'));
  return { there: !!li, locked: !!li?.querySelector('.tunnel.locked') };
});
ok('a sealed door stands in the world, locked', door.there && door.locked, JSON.stringify(door));
// the spell survives a reload
await p.reload();
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1000);
const kept = await p.evaluate(() => document.querySelectorAll('#stage .pages > *').length);
ok('the spell survives a reload', kept === 3, String(kept));
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(400);
await p.screenshot({ path: 'world.png' });
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
