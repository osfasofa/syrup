// The playable floor (ADVENTURE §5, phase A): a scene narrates itself, its
// chips SAY words, and four bare verbs live only where a scene does.
// Seeded for the newborn boot: A is born holding the builder's spells
// (there is no product backdoor — suites seed state), B is born plain.
import { chromium } from '../../node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const fail = [];
const ok = (n, c, x='') => { console.log((c?'  ok ':'FAIL '), n, x); if(!c) fail.push(n); };
const base = process.argv[2] ?? 'http://[::1]:5180/';
const mk = async (url, name, spells = []) => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
  await p.addInitScript(({ name, spells }) => {
    try {
      localStorage.setItem('syrup.awake.v1', '2');
      if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
      localStorage.setItem('syrup.name', name);
      if (spells.length) localStorage.setItem('syrup.spells.v1', JSON.stringify(spells));
    } catch {}
  }, { name, spells });
  await p.goto(url);
  await p.waitForFunction(() => !!window.__syrup, null, { timeout: 20000 });
  await p.waitForTimeout(800);
  await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 20000 });
  return p;
};
const say = async (p, t) => { await p.fill('#say', t); await p.press('#say', 'Enter'); await p.waitForTimeout(450); };
const feedN = (p) => p.evaluate(() => window.__syrup.session().feed().length);
const lastFeed = (p) => p.evaluate(() => { const e = window.__syrup.session().feed().slice(-1)[0]; return e ? { kind: e.kind, body: e.body } : null; });
const log = (p) => p.evaluate(() => window.__syrup.noticeLog());

// ---- A builds the antechamber: a scene with two chips, a locked vault, a key
const pA = await mk(base, 'screw', ['/world', '/branch', '/key', '/hide', '/scene']);
const link = await pA.evaluate(() => window.__syrup.session().link);
const nA0 = await feedN(pA);
await say(pA, '/scene one lamp. spools on every wall, each one a story somebody left. [ look at the shelves ] [ go: the vault ]');
await pA.waitForTimeout(400);
const scene = await pA.evaluate(() => ({ tape: window.__syrup.settingsHelp(), log: window.__syrup.noticeLog(), chips: [...document.querySelectorAll('#choices button')].map(x => x.textContent), feed: window.__syrup.session().feed().length }));
ok('the first sentence rides the notice tape', scene.tape === 'one lamp.', scene.tape);
ok('the whole scene waits in the log, brackets lifted out — once', scene.log.filter(t => t === 'one lamp. spools on every wall, each one a story somebody left.').length === 1, JSON.stringify(scene.log.slice(0, 3)));
ok('two chips stand under the scene', scene.chips.length === 2 && scene.chips[0] === 'look at the shelves' && scene.chips[1] === 'go: the vault', JSON.stringify(scene.chips));
ok('a scene never enters the feed', scene.feed === nA0, String(scene.feed));
ok('a room with no doors says so', scene.log.some(t => t.includes('no way on')), '');

await say(pA, '/branch the vault');
await pA.evaluate(() => { [...document.querySelectorAll('#sayhints button')][1].click(); }); // only those I bring
await pA.waitForFunction(() => window.__syrup.settingsHelp().includes('branched off'), null, { timeout: 15000 });
await pA.waitForTimeout(400);
const vaultCode = await pA.evaluate(() => /#spool=([^&\s]+)/.exec(window.__syrup.session().feed().slice(-1)[0].data.link)?.[1] ?? '');
ok('A branched a locked vault', vaultCode.length > 3, vaultCode);
await say(pA, '/key the vault');
await pA.waitForTimeout(400);

// `look` is SILENT: it re-narrates and posts nothing
const nA1 = await feedN(pA);
await say(pA, 'look');
const looked = await pA.evaluate(() => ({ log: window.__syrup.noticeLog(), feed: window.__syrup.session().feed().length }));
ok('look re-narrates and posts nothing', looked.feed === nA1 && looked.log[2] === 'one lamp. spools on every wall, each one a story somebody left.', JSON.stringify({ feed: looked.feed, nA1, top: looked.log.slice(0, 3) }));
ok('the ways on wear their grade — the author holds the vault key', looked.log[1] === 'ways on: the vault', looked.log[1]);
ok('what lies here is named, and the author already holds it', looked.log[0] === 'lying here: 🗝 a key to the vault (on your ring)', looked.log[0]);
// `/scene` bare reads the room again
await say(pA, '/scene');
ok('bare /scene reads the room', (await log(pA))[2] === 'one lamp. spools on every wall, each one a story somebody left.', '');

// secrets: one whisper stays, one is crossed out
await say(pA, '/hide lowend the bass goes under everything');
await say(pA, '/hide moonlight the walls remember');
await say(pA, '/hide forget moonlight');
const forgot = await pA.evaluate(() => window.__syrup.settingsHelp());
ok('/hide forget crosses a secret out', forgot.includes('forgotten here') && forgot.includes('1 secret'), forgot);
await say(pA, '/hide');
ok('bare /hide counts only live secrets', (await pA.evaluate(() => window.__syrup.settingsHelp())).includes('hides 1'), '');
await pA.waitForTimeout(1500);

// ---- B is born into the room: it speaks first
const pB = await mk(link, 'pokey');
await pB.waitForFunction(() => window.__syrup.noticeLog().some(t => t.startsWith('one lamp.')), null, { timeout: 20000 }).catch(() => {});
await pB.waitForTimeout(600);
const arrival = await pB.evaluate(() => ({ log: window.__syrup.noticeLog(), chips: [...document.querySelectorAll('#choices button')].map(x => x.textContent), hidden: document.getElementById('choices').hidden }));
ok('the room speaks on arrival', arrival.log.some(t => t.startsWith('one lamp.')), JSON.stringify(arrival.log.slice(0, 4)));
ok('B sees the vault as a locked way on', arrival.log.some(t => t === 'ways on: the vault 🔒'), '');
ok('the chips stand for B too', arrival.chips.length === 2 && !arrival.hidden, JSON.stringify(arrival.chips));

// a chip SAYS its words — loud, like speech
const nB0 = await feedN(pB);
await pB.evaluate(() => { [...document.querySelectorAll('#choices button')][0].click(); });
await pB.waitForTimeout(500);
const spoke = await lastFeed(pB);
ok('tapping a chip says the words out loud', (await feedN(pB)) === nB0 + 1 && spoke?.kind === 'note' && spoke.body === 'look at the shelves', JSON.stringify(spoke));
// the vault chip bounces off the lock WITH WORDS, and the try is heard
await pB.evaluate(() => { [...document.querySelectorAll('#choices button')][1].click(); });
await pB.waitForTimeout(500);
const bounced = await pB.evaluate(() => ({ tape: window.__syrup.settingsHelp(), last: window.__syrup.session().feed().slice(-1)[0].body, here: window.__syrup.session().spool.code }));
ok('a locked door talks back', bounced.tape.includes('the vault is locked') && bounced.last === 'go: the vault', JSON.stringify(bounced));
// inventory is a silent whisper
const nB1 = await feedN(pB);
await say(pB, 'i');
const inv = await pB.evaluate(() => window.__syrup.settingsHelp());
ok('inventory whispers, posts nothing', (await feedN(pB)) === nB1 && inv.startsWith('you carry') && inv.includes('nothing'), inv);
// take is the word form of the key chip
await say(pB, 'take key');
await pB.waitForTimeout(700);
const took = await pB.evaluate(() => ({ tape: window.__syrup.settingsHelp(), last: window.__syrup.session().feed().slice(-1)[0].body }));
ok('take puts the key on the ring, out loud', took.tape.includes('on your ring now') && took.last === 'take key', JSON.stringify(took));
await say(pB, 'look');
ok('the way on is open now', (await log(pB)).some(t => t === 'ways on: the vault'), JSON.stringify((await log(pB)).slice(0, 3)));
// the whisper answers once per device — even across a reload
await say(pB, 'lowend');
await pB.waitForTimeout(400);
ok('a live secret answers', (await pB.evaluate(() => window.__syrup.settingsHelp())).includes('the bass goes under'), '');
await say(pB, 'moonlight');
await pB.waitForTimeout(400);
ok('a crossed-out secret stays silent', !(await pB.evaluate(() => window.__syrup.settingsHelp())).includes('walls remember'), '');
await pB.reload();
await pB.waitForFunction(() => !!window.__syrup && !!window.__syrup.session(), null, { timeout: 20000 });
await pB.waitForTimeout(1500);
await say(pB, 'lowend');
await pB.waitForTimeout(400);
const again = await pB.evaluate(() => ({ fired: JSON.parse(localStorage.getItem('syrup.fired.v1') ?? '[]').length, tape: window.__syrup.settingsHelp() }));
ok('a fired secret stays fired across a reload', again.fired === 1 && !again.tape.includes('the bass goes under'), JSON.stringify(again));
// go walks the door by petname
await say(pB, 'go the vault');
await pB.waitForFunction((vc) => !!window.__syrup?.session() && window.__syrup.session().spool.code === vc, vaultCode, { timeout: 25000 }).catch(() => {});
await pB.waitForTimeout(800);
const inside = await pB.evaluate(() => ({ here: window.__syrup.session()?.spool.code ?? '(none)', chips: document.getElementById('choices').hidden }));
ok('go <door> carries B into the vault', inside.here === vaultCode, inside.here);
ok('a room without a scene offers no chips', inside.chips === true, '');
// ...and there, the verbs are just words
const nV = await feedN(pB);
await say(pB, 'look');
const plain = await lastFeed(pB);
ok('outside a scene, look is plain speech', (await feedN(pB)) === nV + 1 && plain?.body === 'look', JSON.stringify(plain));
await b.close();
console.log(fail.length ? `\n${fail.length} FAILURES` : '\nall green');
process.exit(fail.length ? 1 : 0);
