import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
const base = process.argv[2] ?? 'http://[::1]:5180/';
const mk = async (url, name) => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
  await p.addInitScript((n) => {
    try {
      localStorage.setItem('syrup.awake.v1', '2');
      if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
      localStorage.setItem('syrup.name', n);
    } catch {}
  }, name);
  await p.goto(url);
  await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
  await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 15000 });
  await p.waitForTimeout(500);
  return p;
};
const pA = await mk(base, 'screw');
const link = await pA.evaluate(() => window.__syrup.session().link);
const pB = await mk(link, 'pokey');
// A's bus announces the arrival
let joined = '';
for (let i = 0; i < 20; i++) {
  joined = await pA.evaluate(() => window.__syrup.busText());
  if (joined.includes('pokey')) break;
  await pA.waitForTimeout(600);
}
ok("the bus announces who is here", joined.includes('pokey') && joined.includes('here'), joined);
// B speaks; A's bus carries the words
await pB.fill('#say', 'hello from the far side of the tape');
await pB.press('#say', 'Enter');
let said = '';
for (let i = 0; i < 20; i++) {
  said = await pA.evaluate(() => window.__syrup.busText());
  if (said.includes('pokey:')) break;
  await pA.waitForTimeout(600);
}
ok('the bus carries what was said', said.includes('pokey: hello from the far side'), said);
// the bus goes quiet on its own
await pA.waitForTimeout(13000);
const quiet = await pA.evaluate(() => window.__syrup.busText());
ok('the bus clears after a quiet spell', quiet === '', JSON.stringify(quiet));
// the private console never rode the bus
const priv = await pA.evaluate(() => window.__syrup.settingsHelp());
ok('console feedback stays private (not on the bus)', !priv.includes('pokey:'), priv.slice(0, 40));
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
