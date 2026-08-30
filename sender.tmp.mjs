// The first person: joins the link headless, prints a bank record onto deck
// A (real time), cuts the whole record to a plate, and lets the pipeline
// share it — preview up, take wound, wav up.
import { chromium } from 'playwright-core';
const link = process.argv[2];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext();
const p = await ctx.newPage();
p.on('console', (m) => { if (m.type() === 'error') console.log('console.error:', m.text().slice(0, 200)); });
await p.goto(link, { waitUntil: 'load' });
await p.waitForTimeout(6000);
const boot = await p.evaluate(async () => {
  const S = window.__syrup;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 20; i += 1) { if (S.session()) break; await wait(500); }
  await S.ctx.resume().catch(() => null);
  return { ctx: S.ctx.state, session: !!S.session(), device: S.session()?.device, crate: document.querySelector('#crate-count').textContent };
});
console.log('boot', JSON.stringify(boot));
console.log('LINK', await p.evaluate(() => location.href));
// put the first bank record on deck A and wait for the print
const put = await p.evaluate(() => {
  const picker = document.querySelectorAll('#crate .pick-verbs button');
  const names = [...document.querySelectorAll('#crate .pick')].map((e) => e.textContent);
  const b = [...picker].find((x) => x.textContent === 'put on A');
  if (!b) return { ok: false, names };
  b.click();
  return { ok: true, pick: document.querySelector('#crate .pick').textContent };
});
console.log('put', JSON.stringify(put));
for (let i = 0; i < 40; i += 1) {
  const st = await p.evaluate(() => {
    const S = window.__syrup;
    const d = S.decks().a;
    const clip = d?.tape.clips[0]?.[0];
    return { busy: document.querySelector('#deck-a .drop').classList.contains('busy'), secs: clip ? +(((clip.stop - clip.start) / d.tape.sampleRate).toFixed(1)) : 0, ctx: S.ctx.state };
  });
  if (i % 5 === 0) console.log('print', JSON.stringify(st));
  if (!st.busy && st.secs > 1) break;
  await p.waitForTimeout(1000);
}
// tape a loop on the record first, so the cut carries marks
await p.evaluate(async () => {
  const S = window.__syrup;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const A = document.querySelector('#deck-a');
  const d = S.decks().a;
  const sr = d.tape.sampleRate;
  d.seek(Math.round(sr * 1)); await wait(500); S.frame(performance.now());
  A.querySelector('.lin').click();
  d.seek(Math.round(sr * 2.5)); await wait(500); S.frame(performance.now());
  A.querySelector('.lout').click();
  await wait(200);
});
console.log('loop', await p.evaluate(() => { const d = window.__syrup.decks().a; return JSON.stringify(d.tape.loop); }));
const cut = await p.evaluate(async () => {
  const S = window.__syrup;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const n0 = S.crate.plates.length;
  document.querySelector('#deck-a .lcut').click();
  for (let i = 0; i < 40; i += 1) { await wait(500); if (S.crate.plates.length > n0) break; }
  const plate = S.crate.plates.find((x) => !x.url);
  return plate ? { sha: plate.sha256, name: plate.name } : { sha: null, plates: S.crate.plates.length, n0 };
});
console.log('cut', JSON.stringify({ ...cut, sha: cut.sha?.slice(0, 8) }));
if (cut.sha) {
  for (let i = 0; i < 90; i += 1) {
    const st = await p.evaluate((sha) => window.__syrup.pipeline.stateOf(sha), cut.sha);
    console.log('share', JSON.stringify(st));
    if (st.s === 'shared' || st.s === 'failed') break;
    await p.waitForTimeout(2000);
  }
}
// Let the spool flush to the relay before leaving: a wound entry needs its
// websocket moment, and closing at once can lose it.
console.log('lingering 25s for the relay');
await p.waitForTimeout(25000);
console.log('sender done');
await b.close();
