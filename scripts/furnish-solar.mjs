// BUILDER, not a test — this is how the solar demo (sun mellow-marble-856,
// eight worlds, a locked pluto) was furnished, 2026-09-01. Run ONCE for a
// NEW sky; the demo rooms are living fixtures (HANDOFF §6) — never regenerate.
import { chromium } from '../node_modules/playwright-core/index.mjs';
const BASE = 'https://prometheizz-tapestry.vercel.app/';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const c = await b.newContext({ viewport: { width: 1400, height: 900 } });
const p = await c.newPage();
await p.addInitScript(() => {
  localStorage.setItem('syrup.awake.v1', '2');
  localStorage.setItem('syrup.name', 'the astronomer');
  localStorage.setItem('syrup.spells.v1', JSON.stringify(['/world', '/branch', '/key', '/hide']));
});

const boot = async (url) => {
  await p.goto(url);
  await p.waitForFunction(() => !!window.__syrup, null, { timeout: 25000 });
  await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 });
  await p.waitForTimeout(1200);
};
const say = async (t, ms = 600) => { await p.fill('#say', t); await p.press('#say', 'Enter'); await p.waitForTimeout(ms); };
const branch = async (name, withKey) => {
  await say(`/branch ${name}`, 400);
  await p.evaluate((i) => { [...document.querySelectorAll('#sayhints button')][i].click(); }, withKey ? 0 : 1);
  await p.waitForFunction(() => window.__syrup.settingsHelp().includes('branched off'), null, { timeout: 25000 });
  await p.waitForTimeout(700);
  return p.evaluate(() => {
    const e = window.__syrup.session().feed().slice(-1)[0];
    return { code: /#spool=([^&\s]+)/.exec(e.data.link)?.[1] ?? '', link: e.data.link };
  });
};
const leave = async () => {
  await p.evaluate(() => {
    window.__left = false;
    void window.__syrup.session().spool.leave().then(() => { window.__left = true; }).catch(() => { window.__left = true; });
  });
  await p.waitForFunction(() => window.__left === true, null, { timeout: 30000 });
};

// ---- the sun ----
await boot(BASE);
const sunLink = await p.evaluate(() => window.__syrup.session().link);
await say('/spool the sun');
await say('eight worlds turn about this room — walk any door');
const worlds = {};
for (const name of ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']) {
  worlds[name] = await branch(name, true);
  console.log('  wound', name, worlds[name].code);
}
const pluto = await branch('pluto', false);
console.log('  wound pluto (locked)', pluto.code);
await say('/hide persephone pluto', 1000);
await say('a ninth hangs locked; the queen of the underworld keeps its name');
await leave();

// ---- moons ----
const moons = [
  ['earth', [['the moon', 'one grey companion, tide-maker']]],
  ['jupiter', [['io', 'volcano-scarred, innermost'], ['europa', 'an ocean under the ice']]],
  ['saturn', [['titan', 'thick air, methane rain']]],
];
for (const [planet, list] of moons) {
  await boot(worlds[planet].link);
  for (const [mn, note] of list) {
    const m = await branch(mn, true);
    console.log('  wound', mn, 'around', planet, m.code);
    await say(note, 400);
  }
  await leave();
}

// ---- a fresh visitor proves the sky is durable ----
await c.close();
const c2 = await b.newContext({ viewport: { width: 1400, height: 900 } });
const p2 = await c2.newPage();
await p2.goto(sunLink);
await p2.waitForFunction(() => !!window.__syrup, null, { timeout: 25000 });
await p2.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 });
await p2.waitForTimeout(6000);
const sky = await p2.evaluate(() => {
  const s = window.__syrup.session();
  const doors = s.feed().filter(e => e.kind === 'spool');
  return {
    doors: doors.map(e => e.body),
    locked: doors.filter(e => !/[#&]k=/.test(e.data.link ?? '')).map(e => e.body),
    triggers: s.spool.entries.filter(e => e.kind === 'trigger').length,
  };
});
console.log('SKY:', JSON.stringify(sky));
const p3 = await (await b.newContext({})).newPage();
await p3.goto(worlds.jupiter.link);
await p3.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 25000 });
await p3.waitForTimeout(5000);
const jup = await p3.evaluate(() => window.__syrup.session().feed().filter(e => e.kind === 'spool').map(e => `${e.data.role ?? 'child'}:${e.body}`));
console.log('JUPITER:', JSON.stringify(jup));
const good = sky.doors.length === 9 && sky.locked.length === 1 && sky.triggers === 1 && jup.some(x => x.includes('io')) && jup.some(x => x.includes('europa')) && jup.some(x => x.startsWith('home'));
console.log(good ? 'THE SKY HOLDS' : 'SOMETHING FELL');
console.log('SUN:', sunLink);
await b.close();
process.exit(good ? 0 : 1);
