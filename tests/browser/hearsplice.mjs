import { chromium } from '../../node_modules/playwright-core/index.mjs';
import { writeFileSync } from 'node:fs';
const ANTE = 'https://prometheizz-tapestry.vercel.app/#spool=cobalt-cabin-385&relay=wss%3A%2F%2Fspools-relay-production.up.railway.app%2Fyjs&k=ihlpbjorVmCujE9mdaUzfvbal5rIQZSvxQQuTaViWWU';
const CODE = 'cobalt-cabin-385';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
// Seeded for the newborn boot: the dj is born holding /mount.
await p.addInitScript(() => {
  try {
    localStorage.setItem('syrup.awake.v1', '2');
    if (localStorage.getItem('syrup.mode.v1') === null) localStorage.setItem('syrup.mode.v1', 'basic'); // the session app is the ground here (the instrument is the front door since 2026-09-04); a toggle's own choice sticks
    localStorage.setItem('syrup.name', 'the dj');
    localStorage.setItem('syrup.spells.v1', JSON.stringify(['/world', '/mount']));
  } catch {}
});
await p.goto('https://prometheizz-tapestry.vercel.app/');
await p.waitForFunction(() => !!window.__syrup?.session?.() || !!window.__syrup, null, { timeout: 25000 });
await p.waitForFunction(() => !!window.__syrup.session(), null, { timeout: 25000 });
await p.waitForTimeout(1500);
const say = async (t, ms = 700) => { await p.fill('#say', t); await p.press('#say', 'Enter'); await p.waitForTimeout(ms); };
await say(ANTE, 800);
await say(`/mount ${CODE} a`, 500);
await p.waitForFunction(() => window.__syrup.settingsHelp().includes('rides deck A') || window.__syrup.settingsHelp().includes('slipped') || window.__syrup.settingsHelp().includes('no takes'), null, { timeout: 180000 });
const outcome = await p.evaluate(() => window.__syrup.settingsHelp());
console.log('mount:', outcome);
if (!outcome.includes('rides deck A')) process.exit(1);
await p.waitForTimeout(1500);
const clipInfo = await p.evaluate(() => JSON.stringify(window.__syrup.decks().a.tape.clips[0] ?? null));
console.log('clip:', clipInfo);
const diag = await p.evaluate(async () => {
  const d = window.__syrup.decks().a;
  const clip = d.tape.clips[0];
  const start = clip.start ?? 0;
  const stop = clip.stop ?? 0;
  const tries = [];
  for (const [s2, e2, m2] of [[start, stop, 0b0001], [start, stop, 0xf], [0, d.tape.lengthFrames, 0xf]]) {
    const r = await d.exportWav(s2, e2, m2);
    tries.push({ s2, e2, m2, frames: r.frames, bytes: r.wav?.byteLength ?? -1, reduced: r.reduced, type: Object.prototype.toString.call(r.wav) });
    if ((r.wav?.byteLength ?? 0) > 1000) {
      const url = await new Promise((res) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.readAsDataURL(new Blob([r.wav]));
      });
      return { tries, b64: String(url).split(',')[1] };
    }
  }
  return { tries, b64: null };
});
console.log('tries:', JSON.stringify(diag.tries));
if (!diag.b64) { console.log('NO AUDIO EXPORTED'); process.exit(1); }
const b64 = diag.b64;
await b.close();
const wav = Buffer.from(b64, 'base64');
writeFileSync('antechamber.wav', wav);
console.log('exported', wav.length, 'bytes');
// double the data chunk so the splice sings mid-file at the loop wrap
const riff = wav.toString('ascii', 0, 4), wave = wav.toString('ascii', 8, 12);
if (riff === 'RIFF' && wave === 'WAVE') {
  // find the data chunk
  let off = 12;
  let dataOff = -1, dataLen = 0;
  while (off + 8 <= wav.length) {
    const id = wav.toString('ascii', off, off + 4);
    const len = wav.readUInt32LE(off + 4);
    if (id === 'data') { dataOff = off + 8; dataLen = len; break; }
    off += 8 + len + (len % 2);
  }
  if (dataOff > 0) {
    const head = wav.subarray(0, dataOff);
    const data = wav.subarray(dataOff, dataOff + dataLen);
    const out = Buffer.concat([head, data, data]);
    out.writeUInt32LE(4 + (dataOff - 8) + dataLen * 2, 4);
    out.writeUInt32LE(dataLen * 2, dataOff - 4);
    writeFileSync('antechamber-x2.wav', out);
    console.log('doubled ->', out.length, 'bytes (the splice sits at the middle)');
  }
}
