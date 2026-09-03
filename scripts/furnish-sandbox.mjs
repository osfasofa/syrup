// BUILDER, not a test — this is how the sandbox demo room (neon-prism-848)
// was furnished, 2026-09-01. Run ONCE for a NEW sandbox; the demo room is a
// living fixture (HANDOFF §6) — grow it, never regenerate it.
import { chromium } from '../node_modules/playwright-core/index.mjs';
const BASE = 'https://prometheizz-tapestry.vercel.app/';
const TRACKS = ['boom-bap-drums', 'sub-bass', 'half-time-drums', 'electric-keys', 'plucked-lead'];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const c = await b.newContext({ viewport: { width: 1400, height: 900 } });
const p = await c.newPage();
await p.addInitScript(() => {
  localStorage.setItem('syrup.awake.v1', '2');
  localStorage.setItem('syrup.name', 'the caretaker');
  localStorage.setItem('syrup.spells.v1', JSON.stringify(['/world', '/branch', '/key', '/hide']));
});
await p.goto(BASE + '?mode=full');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 25000 });
await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 });
await p.waitForTimeout(2000);
const say = async (t, ms = 700) => { await p.fill('#say', t); await p.press('#say', 'Enter'); await p.waitForTimeout(ms); };
const link = await p.evaluate(() => window.__syrup.session().link);
await say('/spool the sandbox');
await say('a sandbox — drums, bass and keys lie on this tape. play them from the chat, or mount the whole room on a deck.');

for (const name of TRACKS) {
  // drop the bank track on deck A
  await p.evaluate(async (n) => {
    const res = await fetch(`/bank/${n}.wav`);
    const buf = await res.arrayBuffer();
    const dt = new DataTransfer();
    dt.items.add(new File([buf], `${n}.wav`, { type: 'audio/wav' }));
    const drop = document.querySelector('#deck-a .drop');
    drop.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, name);
  // the print rises (recording on), then lands (off, a clip standing).
  // tape.clips is PER-TRACK: clips[0] is track 0's clip list.
  await p.waitForFunction(() => window.__syrup.decks().a?.status().recording === true, null, { timeout: 30000 });
  await p.waitForFunction(() => {
    const d = window.__syrup.decks().a;
    if (!d) return false;
    const c0 = d.tape.clips[0]?.[0];
    return d.status().recording === false && !!c0 && c0.stop > 0;
  }, null, { timeout: 90000 });
  await p.waitForTimeout(1200);
  // the drop itself shares the record as a take (the dub-plate behavior)
  for (let i = 0; i < 40; i++) { if (!(await p.evaluate(() => window.__syrup.pipeline.busy))) break; await p.waitForTimeout(1000); }
  await p.waitForTimeout(1500);
  const takes = await p.evaluate(() => window.__syrup.session().feed().filter(e => e.kind === 'take').length);
  console.log('  cut', name, '— takes on the link:', takes);
}
await say('speak the old word and /mount the sandbox — the seam wears its splice');
await say('/hide lowend a whisper: the bass goes under everything', 1000);
await p.waitForTimeout(3500);
await p.evaluate(async () => { try { await window.__syrup.session().spool.leave(); } catch { /* fine */ } });
await p.waitForTimeout(1500);
await c.close();

// a fresh visitor proves the sandbox is furnished and durable
const p2 = await (await b.newContext({})).newPage();
await p2.goto(link);
await p2.waitForFunction(() => !!window.__syrup?.session(), null, { timeout: 25000 });
await p2.waitForTimeout(7000);
const room = await p2.evaluate(() => {
  const s = window.__syrup.session();
  return {
    takes: s.feed().filter(e => e.kind === 'take').map(e => (e.data.name ?? '').slice(0, 28)),
    notes: s.feed().filter(e => e.kind === 'note').length,
    triggers: s.spool.entries.filter(e => e.kind === 'trigger').length,
  };
});
console.log('SANDBOX:', JSON.stringify(room));
const good = room.takes.length === TRACKS.length && room.triggers === 1 && room.takes.every(t => !t.includes('whole'));
console.log(good ? 'THE SANDBOX STANDS' : 'SOMETHING MISSING');
console.log('LINK:', link);
await b.close();
process.exit(good ? 0 : 1);
