import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-capture', '--use-fake-device-for-media-capture'] });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['microphone'] })).newPage();
await p.goto((process.argv[2] ?? 'http://[::1]:5180/') + '?mode=basic');
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.waitForTimeout(1200);
const born = await p.evaluate(() => ({
  awake0: document.body.classList.contains('awake-0'),
  stage: getComputedStyle(document.getElementById('stage')).display,
  consoleD: getComputedStyle(document.getElementById('console')).display,
  bar: getComputedStyle(document.getElementById('ticklerbar')).display !== 'none',
  name: localStorage.getItem('syrup.name'),
}));
ok('born to one ticker: stage and console hidden, the bar stands', born.awake0 && born.stage === 'none' && born.consoleD === 'none' && born.bar);
ok('born already named by the app', /^[a-z]+-[a-z]+$/.test(born.name ?? ''), born.name ?? '(none)');
// first touch: the terminal wakes, the mic question is asked now
await p.mouse.click(195, 400);
await p.waitForTimeout(800);
const touched = await p.evaluate(async () => ({
  awake1: document.body.classList.contains('awake-1'),
  say: getComputedStyle(document.querySelector('.sayrow')).display !== 'none',
  stageStill: getComputedStyle(document.getElementById('stage')).display === 'none',
  mic: (await navigator.permissions.query({ name: 'microphone' })).state,
}));
ok('first touch wakes the terminal alone', touched.awake1 && touched.say && touched.stageStill, JSON.stringify(touched));
ok('the mic question is behind us', touched.mic === 'granted', touched.mic);
// first words: the world wakes
await p.fill('#say', 'hello from the void');
await p.press('#say', 'Enter');
await p.waitForTimeout(1000);
const woke = await p.evaluate(() => ({
  awake2: !document.body.classList.contains('awake-0') && !document.body.classList.contains('awake-1'),
  stage: getComputedStyle(document.getElementById('stage')).display !== 'none',
  placeholder: document.getElementById('say').placeholder,
}));
ok('first words wake the world', woke.awake2 && woke.stage, JSON.stringify(woke));
ok('the bars call you by your given name', /^type something, [a-z]+-[a-z]+$/.test(woke.placeholder), woke.placeholder);
// you cannot name yourself
await p.fill('#say', '/name rumpelstiltskin');
await p.press('#say', 'Enter');
await p.waitForTimeout(400);
const denied = await p.evaluate(() => window.__syrup.settingsHelp());
ok('you cannot name yourself', denied.includes('no /name here'), denied);
// the waking is remembered
await p.reload();
await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
await p.waitForTimeout(1000);
const kept = await p.evaluate(() => ({
  awake: !document.body.classList.contains('awake-0') && !document.body.classList.contains('awake-1'),
  name: localStorage.getItem('syrup.name'),
}));
ok('the waking and the name are remembered', kept.awake && kept.name === born.name, JSON.stringify(kept));
await p.screenshot({ path: 'newborn.png' });
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
