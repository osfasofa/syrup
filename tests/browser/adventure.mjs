import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
const base = process.argv[2] ?? 'http://[::1]:5180/';
const mk = async (url, name) => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
  await p.goto(url);
  await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
  await p.waitForTimeout(800);
  await p.fill('#say', name);
  await p.press('#say', 'Enter');
  await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 20000 });
  return p;
};
const say = async (p, t) => { await p.fill('#say', t); await p.press('#say', 'Enter'); await p.waitForTimeout(400); };

// A builds: a locked vault, and drops its key in the room
const pA = await mk(base, 'screw');
const link = await pA.evaluate(() => window.__syrup.session().link);
await say(pA, 'xyzzy');
await pA.waitForTimeout(500);
await say(pA, '/branch the vault');
await pA.evaluate(() => { [...document.querySelectorAll('#sayhints button')][1].click(); }); // only those I bring
await pA.waitForFunction(() => window.__syrup.settingsHelp().includes('branched off'), null, { timeout: 15000 });
await pA.waitForTimeout(500);
const vaultCode = await pA.evaluate(() => {
  const e = window.__syrup.session().feed().slice(-1)[0];
  return /#spool=([^&\s]+)/.exec(e.data.link)?.[1] ?? '';
});
ok('A branched a locked vault', vaultCode.length > 3, vaultCode);
await say(pA, '/key the vault');
await pA.waitForTimeout(600);
const dropped = await pA.evaluate(() => {
  const e = window.__syrup.session().feed().slice(-1)[0];
  return { kind: e.kind, body: e.body, keyed: /[#&]k=/.test(e.data.link ?? '') };
});
ok('A left a key lying in the room', dropped.kind === 'item' && dropped.body === 'a key to the vault' && dropped.keyed, JSON.stringify(dropped));

// B arrives, learns the words, sees a locked door and a key
const pB = await mk(link, 'pokey');
await say(pB, 'xyzzy');
await pB.waitForTimeout(800);
const bSees = await pB.evaluate(() => ({
  locked: !!document.querySelector('#feed .tunnel.locked'),
  take: [...document.querySelectorAll('#feed .keytake')].length,
}));
ok('B sees the locked door and the key', bSees.locked && bSees.take === 1, JSON.stringify(bSees));
// B takes the key: the door flips open on sight
await pB.click('#feed .keytake');
await pB.waitForTimeout(800);
await pB.evaluate(() => window.__syrup.stage.go(0));
const flipped = await pB.evaluate((vc) => {
  const chips = [...document.querySelectorAll('#feed .tunnel')].filter(t => t.textContent.includes(vc));
  return {
    help: window.__syrup.settingsHelp(),
    open: chips.some(t => !t.classList.contains('locked')),
    stillLocked: chips.every(t => t.classList.contains('locked')),
  };
}, vaultCode);
ok('the key lands on B\'s ring', flipped.help.includes('on your ring'), flipped.help);
ok('the sealed door OPENS at the sight of the key', flipped.open && !flipped.stillLocked, JSON.stringify({ open: flipped.open }));
// B walks through the once-locked door
await pB.click(`#feed .tunnel:not(.locked)`);
await pB.waitForFunction(() => !!window.__syrup, null, { timeout: 25000 });
await pB.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 }).catch(() => {});
await pB.waitForTimeout(1000);
const inside = await pB.evaluate(() => ({
  here: window.__syrup.session()?.spool.code ?? '(none)',
  named: document.getElementById('say').placeholder,
}));
ok('B stands inside the vault', inside.here === vaultCode, inside.here);
ok('B is still pokey', inside.named === 'type something, pokey', inside.named);
// B's satchel exists, holds the key, and stays off the shelves
const satchel = await pB.evaluate(() => ({
  stored: !!localStorage.getItem('syrup.satchel.v1'),
  listed: document.getElementById('linkslist').textContent.includes((/#spool=([^&]+)/.exec(localStorage.getItem('syrup.satchel.v1') ?? '') ?? [])[1] ?? '@@none'),
}));
ok('B\'s satchel exists and stays off the shelves', satchel.stored && !satchel.listed, JSON.stringify(satchel));
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
