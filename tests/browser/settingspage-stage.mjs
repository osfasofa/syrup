import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write', 'microphone'] });
const p = await c.newPage();
await p.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'mango');
  } catch {}
});
await p.goto('https://prometheizz-tapestry.vercel.app/');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1000);
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(800);

await p.waitForFunction(() => [...document.querySelectorAll('.linkslist li')].some(li => li.querySelector('.lhere')), null, { timeout: 15000 }).catch(() => {});
const r = await p.evaluate(() => {
  const tick = document.getElementById('noticetape');
  const g = tick.getContext('2d');
  let painted = 0;
  if (tick.width > 0) { const d = g.getImageData(0, 0, tick.width, tick.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) painted++; }
  const list = document.getElementById('linkslist');
  const lis = [...list.querySelectorAll('li')];
  const lr = list.getBoundingClientRect();
  const hold = document.querySelector('.holdrow').getBoundingClientRect();
  const foot = document.querySelector('#stage .pages > footer').getBoundingClientRect();
  const burn = document.querySelector('.burnrow button').getBoundingClientRect();
  const fine = document.getElementById('finetickler');
  let finePainted = 0;
  if (fine.width > 0) { const fd = fine.getContext('2d').getImageData(0, 0, fine.width, fine.height).data; for (let i = 3; i < fd.length; i += 4) if (fd[i] > 0) finePainted++; }
  const cur = [...document.querySelectorAll('.linkslist li')].find(li => li.querySelector('.lhere'));
  return {
    holdTexts: [...document.querySelectorAll('.holdrow button')].map(b2 => b2.textContent),
    burnWide: Math.round(burn.width),
    finePainted,
    presence: cur ? cur.textContent : '(no current row)',
    pageName: document.getElementById('pagehead').textContent,
    tapePainted: painted,
    fieldsHidden: getComputedStyle(document.getElementById('whoami')).display === 'none' && getComputedStyle(document.getElementById('alias')).display === 'none',
    moderow: getComputedStyle(document.querySelector('.moderow')).display,
    noCut: lis.every(li => li.getBoundingClientRect().right <= lr.right + 2),
    growsDown: foot.bottom - hold.bottom < 140,
    twoKeys: document.querySelectorAll('.holdrow button').length,
  };
});
ok('the page is called spool', r.pageName.includes('spool'), JSON.stringify(r.pageName).slice(0, 50));
ok('the notice tape rolls at the top', r.tapePainted > 100, String(r.tapePainted));
ok('config fields hidden — the console rules', r.fieldsHidden && r.moderow === 'none');
ok('links window intact, page grows to the bottom', r.noCut && r.growsDown && r.twoKeys === 2, JSON.stringify({ g: r.growsDown }));
ok('copy + new link side by side, burn full-width beneath', r.holdTexts.join(',') === 'copy the link,new link' && r.burnWide >= 300, JSON.stringify({ t: r.holdTexts, w: r.burnWide }));
ok('the fine print rolls', r.finePainted > 80, String(r.finePainted));
ok('the current room shows live presence', r.presence.includes('here now') && r.presence.includes('mango'), JSON.stringify(r.presence).slice(0, 90));

// taps only ask; the notice replaces the old word
await p.click('#burn');
await p.waitForTimeout(200);
const h1 = await p.evaluate(() => window.__syrup.settingsHelp());
ok('tapping burn warns on the tape', h1.includes('hold to burn'), h1);
await p.click('#share');
await p.waitForTimeout(200);
const h2 = await p.evaluate(() => window.__syrup.settingsHelp());
ok('tapping copy replaces the notice', h2.includes('hold it to copy'), h2);
const sh = await p.evaluate(() => { const q = document.getElementById('share').getBoundingClientRect(); return { x: q.x + q.width/2, y: q.y + q.height/2 }; });
await p.mouse.move(sh.x, sh.y); await p.mouse.down();
await p.waitForTimeout(1300);
await p.mouse.up();
await p.waitForTimeout(300);
const copied = await p.evaluate(async () => ({
  clip: await navigator.clipboard.readText().catch(() => ''),
  link: window.__syrup.session()?.link ?? '',
  help: window.__syrup.settingsHelp(),
}));
ok('holding copy copies the link', copied.clip !== '' && copied.clip === copied.link && copied.help.includes('copied'), copied.help);

// the console: /spool names the spool, /name renames you, bare reads
await p.evaluate(() => window.__syrup.stage.go(0));
await p.fill('#say', '/spool the lab');
await p.press('#say', 'Enter');
await p.waitForTimeout(500);
const sp = await p.evaluate(() => ({
  head: document.getElementById('pagehead').textContent,
  help: window.__syrup.settingsHelp(),
  sayVal: document.getElementById('say').value,
}));
ok('/spool names the spool (page header wears it)', sp.head.includes('the lab') && sp.help.includes('the lab') && sp.sayVal === '', JSON.stringify(sp.help));
await p.fill('#say', '/name kiwi');
await p.press('#say', 'Enter');
await p.waitForTimeout(400);
const nm = await p.evaluate(() => window.__syrup.settingsHelp());
ok('you cannot name yourself (charter 66)', nm.includes('no /name here'), nm);
await p.fill('#say', '/spool');
await p.press('#say', 'Enter');
await p.waitForTimeout(300);
const rd = await p.evaluate(() => window.__syrup.settingsHelp());
ok('bare /spool reads onto the tape', rd.includes('spool: the lab'), rd);

// double-tap the tape: the configuration history opens
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(300);
const tp = await p.evaluate(() => { const q = document.getElementById('noticetape').getBoundingClientRect(); return { x: q.x + q.width/2, y: q.y + q.height/2 }; });
await p.mouse.click(tp.x, tp.y); await p.waitForTimeout(80); await p.mouse.click(tp.x, tp.y);
await p.waitForTimeout(300);
const log = await p.evaluate(() => ({
  open: !document.getElementById('noticelog').hidden,
  rows: document.querySelectorAll('#noticelog li').length,
  txt: document.getElementById('noticelog').textContent,
}));
ok('double-tap opens the history', log.open && log.rows >= 4 && log.txt.includes('the lab'), `rows=${log.rows}`);

// the alias survives a reload
await p.reload();
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 15000 });
await p.waitForTimeout(1200);
const persist = await p.evaluate(() => document.getElementById('pagehead').textContent);
ok('the alias survives a reload', persist.includes('the lab'), persist.slice(0, 40));
await p.evaluate(() => window.__syrup.stage.go(1));
await p.waitForTimeout(400);
await p.screenshot({ path: 'spool-page.png' });
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
