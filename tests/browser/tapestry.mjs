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
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.waitForTimeout(800);
await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 20000 });
const say = async (t) => { await p.fill('#say', t); await p.press('#say', 'Enter'); await p.waitForTimeout(400); };
await say('xyzzy');
await say('/branch the grotto');
await p.evaluate(() => { [...document.querySelectorAll('#sayhints button')][0].click(); }); // with the key
await p.waitForFunction(() => window.__syrup.settingsHelp().includes('branched off'), null, { timeout: 15000 });
const link = await p.evaluate(() => window.__syrup.session().link);
const code = (/#spool=([^&]+)/.exec(link) ?? [])[1] ?? '';
const grotto = await p.evaluate(() => /#spool=([^&\s]+)/.exec(window.__syrup.session().feed().slice(-1)[0].data.link)?.[1] ?? '');
const phantom = link.replace(code, 'phantom-attic-000');
await say(`a far door ${phantom}`);
await p.evaluate(() => { [...document.querySelectorAll('#sayhints button')][1].click(); }); // just the door
await p.waitForTimeout(600);
await say('/world');
await p.waitForTimeout(800);
const painted = () => p.evaluate(() => {
  const cv = document.getElementById('tapestry');
  if (cv.width === 0) return 0;
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
  return n;
});
const disc = await p.evaluate(() => window.__syrup.tapestry());
const discPx = await painted();
ok('the record spins on the world page', disc.view === 'disc' && discPx > 3000, JSON.stringify({ ...disc, px: discPx }));
const counts = await p.evaluate(() => ({ ...window.__syrup.tapestry(), feed: window.__syrup.session().feed().length }));
ok('one bead per entry, two spurs (held + sealed)', counts.beads === counts.feed && counts.spurs === 2, JSON.stringify(counts));
const hitsDisc = await p.evaluate(() => window.__syrup.tapestryHits());
ok('satellites carry their grades', hitsDisc.length === 2 && hitsDisc.some(h => h.sealed) && hitsDisc.some(h => !h.sealed), JSON.stringify(hitsDisc.map(h => h.sealed)));
// the nodes stand still while the disc spins
const w1 = await p.evaluate(() => window.__syrup.tapestryHits());
await p.waitForTimeout(700);
const w2 = await p.evaluate(() => window.__syrup.tapestryHits());
const still = w1.length === 2 && w1.every((a, i) => Math.abs(a.x - w2[i].x) < 1.5 && Math.abs(a.y - w2[i].y) < 1.5);
ok('the nodes stand still, tonearm-style', still, JSON.stringify({ a: w1[0], b: w2[0] }));
// drag a node: the constellation is yours, and it is remembered
const cvr = await p.evaluate(() => { const r = document.getElementById('tapestry').getBoundingClientRect(); return { x: r.left, y: r.top }; });
const heldPt = w2.find(x => !x.sealed);
await p.mouse.move(cvr.x + heldPt.x, cvr.y + heldPt.y);
await p.mouse.down();
for (let i = 1; i <= 6; i++) await p.mouse.move(cvr.x + heldPt.x + (55 * i) / 6, cvr.y + heldPt.y + (35 * i) / 6);
await p.mouse.up();
await p.waitForTimeout(400);
const afterDrag = await p.evaluate(() => window.__syrup.tapestryHits());
const moved = afterDrag.find(x => !x.sealed);
const stored = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('syrup.constellation.v1') ?? '{}')).length);
ok('a node drags into place and the constellation is stored', Math.abs(moved.x - (heldPt.x + 55)) < 12 && Math.abs(moved.y - (heldPt.y + 35)) < 12 && stored === 1, JSON.stringify({ from: heldPt, to: moved }));
// tap the sealed node: the zoom shows only a silhouette, no travel
const sealedPt = afterDrag.find(x => x.sealed);
await p.mouse.click(cvr.x + sealedPt.x, cvr.y + sealedPt.y);
await p.waitForTimeout(400);
const lockedFocus = await p.evaluate(() => window.__syrup.tapestryFocus());
const hereStill = await p.evaluate((c2) => location.hash.includes(c2), code);
ok('a locked node zooms to a silhouette, no travel', lockedFocus?.state === 'locked' && hereStill, JSON.stringify(lockedFocus));
await p.mouse.click(cvr.x + 12, cvr.y + 12);
await p.waitForTimeout(300);
// tap the held node: the zoom listens at the door and beads its groove
await p.mouse.click(cvr.x + moved.x, cvr.y + moved.y);
await p.waitForFunction(() => ['ready', 'unknown'].includes(window.__syrup.tapestryFocus()?.state ?? ''), null, { timeout: 15000 });
const peeked = await p.evaluate(() => window.__syrup.tapestryFocus());
const hereYet = await p.evaluate((c2) => location.hash.includes(c2), code);
ok('the zoom looks inside without walking in', peeked?.state === 'ready' && peeked.beads >= 1 && peeked.walkAt !== null && hereYet, JSON.stringify(peeked));
// THE DISC: the groove merges into its circles, and formats swap
const disc45 = await p.evaluate(() => window.__syrup.tapestryDisc());
ok('the groove merges rim and label (45)', disc45.fmt === '45' && disc45.r0Err < 0.5 && disc45.r1Err < 0.5, JSON.stringify(disc45));
await p.fill('#say', '/disc 33');
await p.press('#say', 'Enter');
await p.waitForTimeout(400);
const disc33 = await p.evaluate(() => window.__syrup.tapestryDisc());
ok('/disc 33 reshapes the record', disc33.fmt === '33' && disc33.r1Err < 0.5, JSON.stringify(disc33));
await p.fill('#say', '/disc 45');
await p.press('#say', 'Enter');
await p.waitForTimeout(300);

// SPOOL RELATIVITY: make the viewed spool the centre — no travel
const centerAt = await p.evaluate(() => window.__syrup.tapestryFocus()?.centerAt ?? null);
ok('the zoom offers the centre', centerAt !== null, JSON.stringify(centerAt));
await p.mouse.click(cvr.x + centerAt.x, cvr.y + centerAt.y);
await p.waitForTimeout(500);
const framed = await p.evaluate(() => window.__syrup.tapestryFrame());
const hereFramed = await p.evaluate((c2) => location.hash.includes(c2), code);
ok('the frame shifts to the other spool, nobody travels', framed.center !== 'here' && framed.backAt !== null && hereFramed, JSON.stringify(framed));
await p.mouse.click(cvr.x + framed.backAt.x, cvr.y + framed.backAt.y);
await p.waitForTimeout(400);
const back = await p.evaluate(() => window.__syrup.tapestryFrame());
ok('the pill brings the frame home', back.center === 'here', JSON.stringify(back));

// toggle to lanes: painted, persists
await p.click('#wv-lanes');
await p.waitForTimeout(500);
const lanesPx = await painted();
const lanesView = await p.evaluate(() => window.__syrup.tapestry().view);
ok('the lanes draw too', lanesView === 'lanes' && lanesPx > 1000, String(lanesPx));
await p.reload();
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.waitForTimeout(1000);
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(600);
const kept = await p.evaluate(() => window.__syrup.tapestry().view);
ok('the toggle choice survives a reload', kept === 'lanes', kept);
// the wheel zooms the lanes (anchored at the cursor)
const preWheel = await p.evaluate(() => window.__syrup.tapestryHits()[0]?.x ?? null);
await p.evaluate(() => {
  const cv = document.getElementById('tapestry');
  const r = cv.getBoundingClientRect();
  cv.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, clientX: r.left + r.width * 0.7, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }));
});
await p.waitForTimeout(400);
const postWheel = await p.evaluate(() => window.__syrup.tapestryHits()[0]?.x ?? null);
ok('the wheel zooms the lanes', preWheel !== null && postWheel !== null && Math.abs(postWheel - preWheel) > 2, `${preWheel} -> ${postWheel}`);

// tap the held lane: walk into the grotto
const pt = await p.evaluate(() => {
  const r = document.getElementById('tapestry').getBoundingClientRect();
  const h = window.__syrup.tapestryHits().find(x => !x.sealed);
  return h ? { x: r.left + h.x, y: r.top + h.y } : null;
});
ok('a walkable point stands on the lanes', !!pt, JSON.stringify(pt));
if (pt) {
  await p.mouse.click(pt.x, pt.y);
  await p.waitForFunction(() => !!window.__syrup, null, { timeout: 25000 });
  await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 }).catch(() => {});
  await p.waitForTimeout(800);
  const here = await p.evaluate(() => window.__syrup.session()?.spool.code ?? '(none)');
  ok('tapping the thread walks into the grotto', here === grotto, here);
}
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(700);
await p.screenshot({ path: 'tapestry-lanes.png' });
await p.evaluate(() => { document.getElementById('wv-disc').click(); });
await p.waitForTimeout(700);
await p.screenshot({ path: 'tapestry-disc.png' });
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
