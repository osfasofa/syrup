import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['microphone'] });
const p = await c.newPage();
await p.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'mango');
  } catch {}
});
await p.goto('http://[::1]:5180/');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1000);
await p.waitForTimeout(400);
// a short note and a long one
await p.fill('#say', 'short one');
await p.press('#say', 'Enter');
await p.fill('#say', 'this is a very long message that certainly cannot fit on one narrow phone line and so it must loop around like a ticker tape does');
await p.press('#say', 'Enter');
await p.waitForTimeout(600);
const rows = await p.evaluate(() => {
  const lis = [...document.querySelectorAll('#feed li')];
  const info = lis.map(li => ({
    h: li.offsetHeight,
    loop: !!li.querySelector('.ftext.loop'),
    copies: li.querySelectorAll('.fscroll').length,
    trash: !!li.querySelector('.chip.trash'),
    text: li.textContent.slice(0, 30),
  }));
  return info;
});
ok('two notes, both one-liners', rows.length === 2 && rows.every(r => r.h < 40), JSON.stringify(rows.map(r => r.h)));
ok('the short note stands still', rows[0] && !rows[0].loop && rows[0].copies === 1);
ok('the long note loops with a second copy', rows[1] && rows[1].loop && rows[1].copies === 2, JSON.stringify(rows[1]));
ok('own notes carry the trash', rows.every(r => r.trash));

// the trash sleeps until its row is tapped
const vis = () => p.evaluate(() => [...document.querySelectorAll('#feed li')].map(li => {
  const t = li.querySelector('.chip.trash');
  return t ? getComputedStyle(t).display !== 'none' : false;
}));
ok('trash hidden until a row wakes', (await vis()).every(v => !v), JSON.stringify(await vis()));
const row0 = await p.evaluate(() => { const r = document.querySelectorAll('#feed li')[0].querySelector('.ftext').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; });
await p.mouse.click(row0.x, row0.y);
await p.waitForTimeout(200);
const woke = await p.evaluate(() => ({
  active: document.querySelectorAll('#feed li')[0].classList.contains('active'),
  vis: getComputedStyle(document.querySelectorAll('#feed li')[0].querySelector('.chip.trash')).display !== 'none',
}));
ok('a tap wakes the row and shows its trash', woke.active && woke.vis, JSON.stringify(woke));
const blank = await p.evaluate(() => { const r = document.getElementById('feed').getBoundingClientRect(); return { x: r.x + 20, y: r.bottom - 15 }; });
await p.mouse.click(blank.x, blank.y);
await p.waitForTimeout(200);
const slept = await p.evaluate(() => document.querySelectorAll('#feed li.active').length);
ok('a tap on blank space puts it back to sleep', slept === 0, String(slept));

// hold the looping row: the tape follows the finger and the crawl pauses
const loopRow = await p.evaluate(() => { const r = document.querySelectorAll('#feed li')[1].querySelector('.ftext.loop').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; });
await p.mouse.move(loopRow.x, loopRow.y); await p.mouse.down();
await p.waitForTimeout(250);
const t1 = await p.evaluate(() => document.querySelectorAll('#feed li')[1].querySelector('.ftrack').style.transform);
await p.waitForTimeout(350);
const t2 = await p.evaluate(() => document.querySelectorAll('#feed li')[1].querySelector('.ftrack').style.transform);
ok('held still, the tape holds still', t1 === t2, `${t1} vs ${t2}`);
for (let i = 1; i <= 5; i++) await p.mouse.move(loopRow.x - 60*i/5, loopRow.y);
await p.waitForTimeout(150);
const t3 = await p.evaluate(() => document.querySelectorAll('#feed li')[1].querySelector('.ftrack').style.transform);
await p.mouse.up();
const px = (t) => Number((/translateX\((-?[\d.]+)px\)/.exec(t) ?? [])[1] ?? 0);
ok('the drag scrubs the tape', Math.abs(px(t3) - px(t2)) > 30, `${t2} -> ${t3}`);
await p.waitForTimeout(400);
const t4 = await p.evaluate(() => document.querySelectorAll('#feed li')[1].querySelector('.ftrack').style.transform);
ok('let go and the crawl resumes', Math.abs(px(t4) - px(t3)) > 3, `${t3} -> ${t4}`);
// trash the long note: crossed out, forgotten by, no trash, still one line
await p.evaluate(() => { [...document.querySelectorAll('#feed li')][1].querySelector('.chip.trash').click(); });
await p.waitForTimeout(500);
const goneNote = await p.evaluate(() => {
  const li = [...document.querySelectorAll('#feed li')][1];
  return {
    dots: li.textContent.includes('…'),
    contentGone: !li.textContent.includes('very long message'),
    label: li.textContent.includes('forgotten by mango'),
    trash: !!li.querySelector('.chip.trash'),
    play: !!li.querySelector('.chip:not(.trash):not([hidden])'),
  };
});
ok('a trashed note becomes dots, forgotten by mango, no chips', goneNote.dots && goneNote.contentGone && goneNote.label && !goneNote.trash && !goneNote.play, JSON.stringify(goneNote));
// a voice take: record, send, then forget it — play must vanish.
// The presigned upload only exists on the deployment, so this half runs
// against live (the dev server has no /api/blob and the take never lands).
const LIVE = process.argv[1].includes('live') || false;
if (!LIVE) {
  console.log('  (skipped on dev: the voice-take half needs the live blob api)');
} else {
const tr = await p.evaluate(() => { const r = document.getElementById('talk').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; });
await p.mouse.move(tr.x, tr.y); await p.mouse.down();
await p.waitForFunction(() => document.getElementById('talk').classList.contains('rec'), null, { timeout: 5000 }).catch(() => {});
await p.waitForTimeout(1300);
await p.mouse.up();
await p.waitForFunction(() => !document.getElementById('memorow').hidden, null, { timeout: 5000 });
await p.click('#memo-send');
await p.waitForFunction(() => window.__syrup.session()?.feed().some(e => e.kind === 'take'), null, { timeout: 20000 });
await p.waitForFunction(() => [...document.querySelectorAll('#feed li')].filter(li => li.textContent.includes('voice ·')).length === 1, null, { timeout: 15000 });
await p.waitForTimeout(500);
const takeRow = await p.evaluate(() => {
  const li = [...document.querySelectorAll('#feed li')].find(l => l.textContent.includes('voice ·'));
  return { play: !!li.querySelector('.chip:not(.trash):not([hidden])'), trash: !!li.querySelector('.chip.trash') };
});
ok('a live take offers play + trash', takeRow.play && takeRow.trash, JSON.stringify(takeRow));
await p.evaluate(() => { [...document.querySelectorAll('#feed li')].find(l => l.textContent.includes('voice ·')).querySelector('.chip.trash').click(); });
await p.waitForTimeout(600);
const goneTake = await p.evaluate(() => {
  const li = [...document.querySelectorAll('#feed li')].find(l => l.textContent.includes('forgotten by'));
  return {
    dots: !!li && li.textContent.includes('…'),
    contentGone: !!li && !li.textContent.includes('voice ·'),
    play: !!li && !!li.querySelector('.chip:not(.trash):not([hidden])'),
    trash: !!li && !!li.querySelector('.chip.trash'),
  };
});
ok('a forgotten take: dots only, no play, no trash', goneTake.dots && goneTake.contentGone && !goneTake.play && !goneTake.trash, JSON.stringify(goneTake));
}
await p.screenshot({ path: 'feedticker.png' });
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
