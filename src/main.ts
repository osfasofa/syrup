// SYRUP — two turntables and a cassette in a browser. S0: ONE deck boots from
// the pinned platform, takes a dropped WAV, and plays it slowed with the pitch
// following — the whole idiom in its smallest honest form. The charter
// (CHARTER.md) binds this file; tests/node/charter.test.mjs enforces it.

import type { DeckController } from '@sk/audio/deck';
import { XPORT } from '@sk/audio/tape-fmt.gen';
import { bootDeck, makeContext, releaseDeck } from './decks/boot';
import { printFile } from './decks/print';
import { DECK_A } from './decks/profiles';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (e === null) throw new Error(`missing #${id}`);
  return e as T;
}

const statusEl = el('status');
const errEl = el('err');
const counterEl = el('counter');
const dropEl = el('drop');
const fileEl = el<HTMLInputElement>('file');
const playBtn = el<HTMLButtonElement>('play');
const stopBtn = el<HTMLButtonElement>('stop');
const revBtn = el<HTMLButtonElement>('rev');
const rateBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-rate]'));
const meterOut = el('m-out');

// One context, created suspended and pinned to the tape's rate; gestures
// only ever resume it.
const ctx = await makeContext(DECK_A);
void ctx.suspend();

// The output bus. S1 replaces this single gain with the crossfader; every
// deck already hands its output here rather than to the speakers.
const bus = ctx.createGain();
bus.connect(ctx.destination);

let deck: DeckController | null = null;
let rate = 1;
let reversed = false;
let printing = false;

bootDeck(ctx, DECK_A, bus)
  .then((d) => {
    deck = d;
    const clip = d.tape.clips[0]?.[0];
    if (clip) dropEl.textContent = `a record is on the deck — ${fmtTime(clip.stop - clip.start, d.tape.sampleRate)}. drop another to replace it`;
    statusEl.textContent = clip ? 'ready' : 'nothing on the deck yet';
  })
  .catch((err: unknown) => {
    errEl.textContent = err instanceof Error ? err.message : String(err);
  });

// ------------------------------------------------------------------ helpers

function resume(): void {
  if (ctx.state !== 'running') void ctx.resume();
}
// Any touch on the page is the gesture that may resume the context; nothing
// else ever does. A file picked or dropped after that first touch then boots
// audio without a second ceremony.
document.addEventListener('pointerdown', resume, { passive: true });

// Leaving the page releases the tape: the worker's OPFS sync-access handles
// are exclusive, and a reload whose old document lingers (bfcache, a slow
// teardown) leaves the NEW page's boot waiting on a lock that never frees.
// Observed on the first same-tab reload; a fresh tab never showed it.
addEventListener('pagehide', () => {
  if (deck) releaseDeck(deck);
});

function fmtTime(frames: number, sr: number): string {
  const s = Math.max(0, frames) / sr;
  const m = Math.floor(s / 60);
  return `${String(m)}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
}

function applySpeed(): void {
  deck?.speed(reversed ? -rate : rate);
}

// ------------------------------------------------------------------ the record

async function loadFile(file: File): Promise<void> {
  if (!deck || printing) return;
  resume();
  printing = true;
  errEl.textContent = '';
  dropEl.classList.add('busy');
  try {
    await printFile(ctx, deck, file, (f) => {
      dropEl.textContent = `printing ${file.name} … ${String(Math.round(f * 100))}%`;
    });
    dropEl.textContent = file.name;
    statusEl.textContent = 'ready';
  } catch (err) {
    errEl.textContent = err instanceof Error ? err.message : String(err);
    dropEl.textContent = 'drop a WAV here, or tap to pick one';
  } finally {
    dropEl.classList.remove('busy');
    printing = false;
    applySpeed();
  }
}

dropEl.addEventListener('click', () => fileEl.click());
fileEl.addEventListener('change', () => {
  const f = fileEl.files?.[0];
  if (f) void loadFile(f);
  fileEl.value = '';
});
for (const ev of ['dragenter', 'dragover'] as const) {
  dropEl.addEventListener(ev, (e) => {
    e.preventDefault();
    dropEl.classList.add('over');
  });
}
dropEl.addEventListener('dragleave', () => dropEl.classList.remove('over'));
dropEl.addEventListener('drop', (e) => {
  e.preventDefault();
  dropEl.classList.remove('over');
  const f = e.dataTransfer?.files[0];
  if (f) void loadFile(f);
});

// ------------------------------------------------------------------ transport

playBtn.addEventListener('click', () => {
  if (!deck || printing) return;
  resume();
  applySpeed();
  deck.play();
});
stopBtn.addEventListener('click', () => {
  if (!deck || printing) return;
  deck.stop();
});
revBtn.addEventListener('click', () => {
  reversed = !reversed;
  revBtn.classList.toggle('on', reversed);
  applySpeed();
});
for (const b of rateBtns) {
  b.addEventListener('click', () => {
    rate = Number(b.dataset['rate']);
    for (const o of rateBtns) o.classList.toggle('on', o === b);
    applySpeed();
  });
}

// ------------------------------------------------------------------ frame loop

function frame(): void {
  if (deck) {
    deck.tick();
    const s = deck.status();
    counterEl.textContent = fmtTime(s.pos, s.sampleRate);
    const rolling = s.state === XPORT.ROLLING || s.state === XPORT.SPINUP;
    playBtn.classList.toggle('on', rolling);
    const bar = meterOut.firstElementChild as HTMLElement | null;
    if (bar) bar.style.width = `${String(Math.min(100, s.outPeak * 100))}%`;
    meterOut.classList.toggle('hot', s.outPeak > 0.98);
    if (!printing) {
      statusEl.textContent = s.dead
        ? 'the audio engine died — reload'
        : rolling
          ? `${reversed ? '◀ ' : ''}${s.speed.toFixed(2)}× ${(12 * Math.log2(Math.max(0.01, Math.abs(s.speed)))).toFixed(1)} st`
          : s.underruns > 0
            ? `stopped · ${String(s.underruns)} underruns`
            : 'stopped';
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// The acceptance harness's hand (tests/browser): the live objects, read-only by
// convention. Never a product surface.
declare global {
  interface Window {
    __syrup?: { ctx: AudioContext; deck: () => DeckController | null };
  }
}
window.__syrup = { ctx, deck: () => deck };
