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
const link = await p.evaluate(() => window.__syrup.session().link);
const code = await p.evaluate(() => window.__syrup.session().spool.code);
// a bare paste of THIS room's link only says so
await p.fill('#say', link);
await p.press('#say', 'Enter');
await p.waitForTimeout(400);
const own = await p.evaluate(() => ({ help: window.__syrup.settingsHelp(), val: document.getElementById('say').value }));
ok('pasting your own link says you are here', own.help.includes('already here') && own.val === '', own.help);
// a bare FOREIGN link is remembered among the spools, not opened
const foreign = link.replace(code, 'amber-vault-777');
await p.fill('#say', foreign);
await p.press('#say', 'Enter');
await p.waitForTimeout(600);
const kept = await p.evaluate(() => ({
  help: window.__syrup.settingsHelp(),
  here: location.hash,
  listed: document.getElementById('linkslist').textContent.includes('amber-vault-777'),
}));
ok('a bare paste joins the spools, no teleport', kept.help.includes('joined your spools') && kept.here.includes(code) && kept.listed, JSON.stringify({ h: kept.help.slice(0, 40), l: kept.listed }));

// /go: bare lists the spools; a code answers; nonsense is told so
const cmd = async (t) => { await p.fill('#say', t); await p.press('#say', 'Enter'); await p.waitForTimeout(500); return p.evaluate(() => window.__syrup.settingsHelp()); };
const goList = await cmd('/go');
ok('/go lists your spools', goList.includes('your spools:') && goList.includes('amber-vault-777'), goList.slice(0, 60));
const goHere = await cmd(`/go ${code}`);
ok('/go to this room says so', goHere.includes('already here'), goHere);
const goNo = await cmd('/go zebra');
ok('/go to nowhere is told so', goNo.includes('no spool called'), goNo);

// the console completes like a terminal
await p.fill('#say', '/');
await p.evaluate(() => document.getElementById('say').dispatchEvent(new Event('input')));
await p.waitForTimeout(150);
const slash = await p.evaluate(() => ({
  hidden: document.getElementById('sayhints').hidden,
  chips: [...document.querySelectorAll('#sayhints button')].map(b2 => b2.textContent),
}));
ok('a bare slash lists the commands', !slash.hidden && slash.chips.includes('/go') && slash.chips.includes('/spool') && !slash.chips.includes('/name'), JSON.stringify(slash.chips));
await p.fill('#say', '/g');
await p.evaluate(() => document.getElementById('say').dispatchEvent(new Event('input')));
await p.press('#say', 'Tab');
await p.waitForTimeout(100);
const tabbed = await p.evaluate(() => ({ v: document.getElementById('say').value, cmd: document.getElementById('say').classList.contains('cmd') }));
ok('Tab completes /g to /go and lights the box', tabbed.v === '/go ' && tabbed.cmd, JSON.stringify(tabbed));
await p.waitForTimeout(150);
const argHints = await p.evaluate(() => [...document.querySelectorAll('#sayhints button')].map(b2 => b2.textContent));
ok('/go lists the spools as chips', argHints.includes('amber-vault-777'), JSON.stringify(argHints).slice(0, 80));
await p.fill('#say', '/go am');
await p.evaluate(() => document.getElementById('say').dispatchEvent(new Event('input')));
await p.press('#say', 'Tab');
await p.waitForTimeout(100);
const done = await p.evaluate(() => document.getElementById('say').value);
ok('Tab finishes the spool code', done === '/go amber-vault-777', done);
await p.evaluate(() => { const el2 = document.getElementById('say'); el2.value = ''; el2.dispatchEvent(new Event('input')); });

// a link among words becomes a TUNNEL in chat, never the raw URL — and
// sharing a keyed link first asks the grade
await p.fill('#say', `come through here ${link}`);
await p.press('#say', 'Enter');
await p.waitForTimeout(400);
const choice = await p.evaluate(() => [...document.querySelectorAll('#sayhints button')].map(b2 => b2.textContent));
ok('sharing asks the grade first', choice.length === 2 && choice[0].includes('with the key') && choice[1].includes('just the door'), JSON.stringify(choice));
await p.evaluate(() => { [...document.querySelectorAll('#sayhints button')][0].click(); });
await p.waitForTimeout(600);
const row = await p.evaluate(() => {
  const li = [...document.querySelectorAll('#feed li')].pop();
  const tun = li.querySelector('.tunnel');
  return {
    hasTunnel: !!tun,
    label: tun?.textContent ?? '',
    noRawUrl: !li.textContent.includes('https'),
    dataLink: tun?.getAttribute('data-link') ?? '',
  };
});
ok('the shared link is an obfuscated tunnel chip', row.hasTunnel && row.label === `⇒ ${code}` && row.noRawUrl, JSON.stringify({ l: row.label, raw: !row.noRawUrl }));
const doorEntry = await p.evaluate(() => {
  const e = window.__syrup.session().feed().slice(-1)[0];
  return { kind: e.kind, body: e.body, hasLink: !!e.data.link };
});
ok('the share wound a real door entry (kind spool, words as petname)', doorEntry.kind === 'spool' && doorEntry.body === 'come through here' && doorEntry.hasLink, JSON.stringify(doorEntry));
ok('the tunnel carries the real link underneath', row.dataLink === link);
// the sealed grade: just the door — a locked chip that answers with words.
// (A sealed door to a room whose key YOU hold shows open — the flip — so
// the locked case needs a phantom room.)
const phantom = link.replace(code, 'phantom-attic-000');
await p.fill('#say', `and the locked way ${phantom}`);
await p.press('#say', 'Enter');
await p.waitForTimeout(400);
await p.evaluate(() => { [...document.querySelectorAll('#sayhints button')][1].click(); });
await p.waitForTimeout(600);
const lockedRow = await p.evaluate(() => {
  const li = [...document.querySelectorAll('#feed li')].pop();
  const tun = li.querySelector('.tunnel.locked');
  return { there: !!tun, keyless: tun ? !/[#&]k=/.test(tun.getAttribute('data-link')) : false, label: tun?.textContent ?? '' };
});
ok('the sealed share is a locked door without the key', lockedRow.there && lockedRow.keyless && lockedRow.label.includes('🔒'), JSON.stringify(lockedRow));
const hereBefore = await p.evaluate(() => location.hash);
await p.click('#feed .tunnel.locked');
await p.waitForTimeout(400);
const lockedSay = await p.evaluate(() => window.__syrup.settingsHelp());
const hereAfter = await p.evaluate(() => location.hash);
ok('a locked door answers with words, never travel', lockedSay.includes('locked') && hereAfter === hereBefore, lockedSay);

// legacy: a raw URL inside a plain note still renders as a tunnel
await p.evaluate((l) => window.__syrup.session().note(`legacy door ${l}`), link);
await p.waitForTimeout(600);
const legacy = await p.evaluate(() => {
  const li = [...document.querySelectorAll('#feed li')].find(l2 => l2.textContent.includes('legacy door'));
  return { there: !!li, tunnel: !!li?.querySelector('.tunnel'), noRaw: !!li && !li.textContent.includes('https') };
});
ok('legacy URL-in-note still tunnels', legacy.there && legacy.tunnel && legacy.noRaw, JSON.stringify(legacy));

// clicking the open tunnel goes through (round-trips into the same room here)
await p.click('#feed .tunnel:not(.locked)');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 }).catch(() => {});
const through = await p.evaluate((c2) => ({
  hash: location.hash.includes(c2),
  booted: !!window.__syrup.session(),
  named: document.getElementById('say').placeholder,
}), code);
ok('the tunnel opens the room', through.hash && through.booted, JSON.stringify(through));
ok('your name rides through the tunnel', through.named === 'type something, mango', through.named);
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
