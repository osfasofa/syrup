// BUILDER, not a test — furnished the moons of the REAL solar demo (earth,
// jupiter, saturn), 2026-09-01. Already run; running it again doubles the
// moons. Kept as the record of how (HANDOFF §5: fresh context per room).
import { chromium } from '../node_modules/playwright-core/index.mjs';
const SUN = 'https://prometheizz-tapestry.vercel.app/#spool=mellow-marble-856&relay=wss%3A%2F%2Fspools-relay-production.up.railway.app%2Fyjs&k=umXIhMGyM-Qb7yB0cOdCCOwEnLxd-jUKromJOqvFptI';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p0 = await (await b.newContext({})).newPage();
await p0.goto(SUN);
await p0.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 25000 });
await p0.waitForTimeout(5000);
const doors = await p0.evaluate(() => Object.fromEntries(window.__syrup.session().feed().filter(e => e.kind === 'spool').map(e => [e.body, e.data.link])));
await p0.context().close();

const furnish = async (link, jobs) => {
  const c = await b.newContext({});
  const p = await c.newPage();
  await p.addInitScript(() => {
    localStorage.setItem('syrup.awake.v1', '2');
    localStorage.setItem('syrup.name', 'the astronomer');
    localStorage.setItem('syrup.spells.v1', JSON.stringify(['/world', '/branch']));
  });
  await p.goto(link);
  await p.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 25000 });
  await p.waitForTimeout(2500);
  const say = async (t, ms = 700) => { await p.fill('#say', t); await p.press('#say', 'Enter'); await p.waitForTimeout(ms); };
  for (const [name, note] of jobs) {
    await say(`/branch ${name}`, 400);
    await p.evaluate(() => { [...document.querySelectorAll('#sayhints button')][0].click(); });
    await p.waitForFunction(() => window.__syrup.settingsHelp().includes('branched off'), null, { timeout: 25000 });
    await say(note, 500);
  }
  await p.waitForTimeout(3500);
  await p.evaluate(async () => { try { await window.__syrup.session().spool.leave(); } catch { /* held locally anyway */ } });
  await p.waitForTimeout(1500);
  await c.close();
};
await furnish(doors.jupiter, [['io', 'volcano-scarred, innermost'], ['europa', 'an ocean under the ice']]);
console.log('jupiter furnished');
await furnish(doors.saturn, [['titan', 'thick air, methane rain']]);
console.log('saturn furnished');

// census
const check = async (label, link, want) => {
  const c = await b.newContext({});
  const p = await c.newPage();
  await p.goto(link);
  await p.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 25000 });
  let seen = [];
  for (let i = 0; i < 14; i++) {
    seen = await p.evaluate(() => window.__syrup.session().feed().filter(e => e.kind === 'spool').map(e => e.body));
    if (seen.filter(x => x !== 'the sun').length >= want) break;
    await p.waitForTimeout(2000);
  }
  await c.close();
  console.log(`${label}:`, JSON.stringify(seen));
  return seen.filter(x => x !== 'the sun').length >= want;
};
const ok1 = await check('earth', doors.earth, 1);
const ok2 = await check('jupiter', doors.jupiter, 2);
const ok3 = await check('saturn', doors.saturn, 1);
console.log(ok1 && ok2 && ok3 ? 'THE SKY HOLDS' : 'SOMETHING FELL');
console.log('SUN:', SUN);
await b.close();
process.exit(ok1 && ok2 && ok3 ? 0 : 1);
