// SYRUP — two turntables and a cassette in a browser. S1: two decks boot from
// the pinned platform, each takes a dropped WAV and plays it slowed with the
// pitch following, and one crossfader sits between them — the doubles gesture
// (the same record on both, one a beat behind) is now possible. The charter
// (CHARTER.md) binds this file; tests/node/charter.test.mjs enforces it.

import type { DeckController } from '@sk/audio/deck';
import { XPORT } from '@sk/audio/tape-fmt.gen';
import { bootDeck, claimPage, makeContext, releaseDeck } from './decks/boot';
import { printFile } from './decks/print';
import { DECK_A, DECK_B } from './decks/profiles';
import { Crossfader } from './mixer/crossfader';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (e === null) throw new Error(`missing #${id}`);
  return e as T;
}

function fmtTime(frames: number, sr: number): string {
  const s = Math.max(0, frames) / sr;
  const m = Math.floor(s / 60);
  return `${String(m)}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
}

const errEl = el('err');

// One context, created suspended and pinned to deck A's tape rate; gestures
// only ever resume it. Both decks share it — the deck records only at its
// tape's own rate, and two tapes at two rates cannot both be right.
const ctx = await makeContext(DECK_A);
void ctx.suspend();

function resume(): void {
  if (ctx.state !== 'running') void ctx.resume();
}
// Any touch on the page is the gesture that may resume the context; nothing
// else ever does. A file picked or dropped after that first touch then boots
// audio without a second ceremony.
document.addEventListener('pointerdown', resume, { passive: true });

// ------------------------------------------------------------------ the fader

const fader = new Crossfader(ctx);
fader.out.connect(ctx.destination);

const faderEl = el<HTMLInputElement>('fader');
const hamsterBtn = el<HTMLButtonElement>('hamster');
faderEl.addEventListener('input', () => fader.set(Number(faderEl.value) / 1000));
hamsterBtn.addEventListener('click', () => {
  fader.hamster(!fader.state.hamster);
  hamsterBtn.classList.toggle('on', fader.state.hamster);
});
for (const which of ['a', 'b'] as const) {
  const btn = el<HTMLButtonElement>(`cut-${which}`);
  const hold = (e: PointerEvent): void => {
    e.preventDefault();
    btn.setPointerCapture(e.pointerId);
    btn.classList.add('held');
    fader.cut(which);
  };
  const release = (): void => {
    if (fader.state.cut !== which) return;
    btn.classList.remove('held');
    fader.cut(null);
  };
  btn.addEventListener('pointerdown', hold);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
}

// ------------------------------------------------------------------ a deck

class DeckUI {
  deck: DeckController | null = null;
  private rate = 1;
  private reversed = false;
  private printing = false;
  private readonly root: HTMLElement;
  private readonly dropEl: HTMLElement;
  private readonly fileEl: HTMLInputElement;
  private readonly statusEl: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly meterEl: HTMLElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly revBtn: HTMLButtonElement;
  private readonly rateBtns: HTMLButtonElement[];

  constructor(id: string) {
    this.root = el(id);
    const q = <T extends HTMLElement>(sel: string): T => {
      const e = this.root.querySelector<T>(sel);
      if (e === null) throw new Error(`#${id} is missing ${sel}`);
      return e;
    };
    this.dropEl = q('.drop');
    this.fileEl = q<HTMLInputElement>('.file');
    this.statusEl = q('.status');
    this.counterEl = q('.counter');
    this.meterEl = q('.meter');
    this.playBtn = q<HTMLButtonElement>('.play');
    this.revBtn = q<HTMLButtonElement>('.rev');
    this.rateBtns = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-rate]'));

    this.dropEl.addEventListener('click', () => this.fileEl.click());
    this.fileEl.addEventListener('change', () => {
      const f = this.fileEl.files?.[0];
      if (f) void this.load(f);
      this.fileEl.value = '';
    });
    for (const ev of ['dragenter', 'dragover'] as const) {
      this.dropEl.addEventListener(ev, (e) => {
        e.preventDefault();
        this.dropEl.classList.add('over');
      });
    }
    this.dropEl.addEventListener('dragleave', () => this.dropEl.classList.remove('over'));
    this.dropEl.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dropEl.classList.remove('over');
      const f = e.dataTransfer?.files[0];
      if (f) void this.load(f);
    });

    this.playBtn.addEventListener('click', () => {
      if (!this.deck || this.printing) return;
      resume();
      this.applySpeed();
      this.deck.play();
    });
    q<HTMLButtonElement>('.stop').addEventListener('click', () => {
      if (!this.deck || this.printing) return;
      this.deck.stop();
    });
    this.revBtn.addEventListener('click', () => {
      this.reversed = !this.reversed;
      this.revBtn.classList.toggle('on', this.reversed);
      this.applySpeed();
    });
    for (const b of this.rateBtns) {
      b.addEventListener('click', () => {
        this.rate = Number(b.dataset['rate']);
        for (const o of this.rateBtns) o.classList.toggle('on', o === b);
        this.applySpeed();
      });
    }
  }

  /** The crate: one button per factory record. Choosing one is a drop. */
  crate(records: BankRecord[]): void {
    const row = this.root.querySelector<HTMLElement>('.bank');
    if (!row) return;
    for (const r of records) {
      const b = document.createElement('button');
      b.textContent = r.name;
      b.title = `${String(r.bpm)} bpm · ${String(r.bars)} bars`;
      b.addEventListener('click', () => {
        void (async () => {
          for (const o of row.querySelectorAll('button')) o.classList.toggle('on', o === b);
          const res = await fetch(r.file);
          if (!res.ok) throw new Error(`${r.name}: HTTP ${String(res.status)}`);
          await this.load(new File([await res.blob()], `${r.id}.wav`, { type: 'audio/wav' }));
        })().catch((err: unknown) => {
          errEl.textContent = err instanceof Error ? err.message : String(err);
        });
      });
      row.appendChild(b);
    }
  }

  attach(deck: DeckController): void {
    this.deck = deck;
    const clip = deck.tape.clips[0]?.[0];
    if (clip) {
      this.dropEl.textContent = `a record is on the deck — ${fmtTime(clip.stop - clip.start, deck.tape.sampleRate)}. drop another to replace it`;
    }
    this.statusEl.textContent = clip ? 'ready' : 'nothing on the deck yet';
  }

  private applySpeed(): void {
    this.deck?.speed(this.reversed ? -this.rate : this.rate);
  }

  private async load(file: File): Promise<void> {
    if (!this.deck || this.printing) return;
    resume();
    this.printing = true;
    errEl.textContent = '';
    this.dropEl.classList.add('busy');
    try {
      await printFile(ctx, this.deck, file, (f) => {
        this.dropEl.textContent = `printing ${file.name} … ${String(Math.round(f * 100))}%`;
      });
      this.dropEl.textContent = file.name;
      this.statusEl.textContent = 'ready';
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : String(err);
      this.dropEl.textContent = 'drop a WAV here, or tap to pick one';
    } finally {
      this.dropEl.classList.remove('busy');
      this.printing = false;
      this.applySpeed();
    }
  }

  frame(): void {
    const d = this.deck;
    if (!d) return;
    d.tick();
    const s = d.status();
    this.counterEl.textContent = fmtTime(s.pos, s.sampleRate);
    const rolling = s.state === XPORT.ROLLING || s.state === XPORT.SPINUP;
    this.playBtn.classList.toggle('on', rolling);
    const bar = this.meterEl.firstElementChild as HTMLElement | null;
    if (bar) bar.style.width = `${String(Math.min(100, s.outPeak * 100))}%`;
    this.meterEl.classList.toggle('hot', s.outPeak > 0.98);
    if (!this.printing) {
      this.statusEl.textContent = s.dead
        ? 'the audio engine died — reload'
        : rolling
          ? `${this.reversed ? '◀ ' : ''}${s.speed.toFixed(2)}× ${(12 * Math.log2(Math.max(0.01, Math.abs(s.speed)))).toFixed(1)} st`
          : s.underruns > 0
            ? `stopped · ${String(s.underruns)} underruns`
            : 'stopped';
    }
  }
}

const uiA = new DeckUI('deck-a');
const uiB = new DeckUI('deck-b');

interface BankRecord {
  id: string;
  name: string;
  file: string;
  bpm: number;
  bars: number;
  seconds: number;
}

// The crate is optional: a build without the bank still runs, with drops only.
void fetch('/bank/bank.json')
  .then((r) => (r.ok ? (r.json() as Promise<{ records: BankRecord[] }>) : null))
  .then((bank) => {
    if (!bank) return;
    uiA.crate(bank.records);
    uiB.crate(bank.records);
  })
  .catch(() => undefined);

// Deck A first: it pinned the context. Deck B's tape was made at this
// context's rate on its first run; a B tape from another rate cannot record
// and the print path says so rather than pretending.
const bootAll = (async () => {
  if (!(await claimPage())) {
    throw new Error('SYRUP is already open in another tab — use that one, or close it and reload');
  }
  const a = await bootDeck(ctx, DECK_A, fader.a);
  uiA.attach(a);
  const b = await bootDeck(ctx, DECK_B, fader.b);
  uiB.attach(b);
})().catch((err: unknown) => {
  errEl.textContent = err instanceof Error ? err.message : String(err);
});

// Leaving the page releases both tapes (see `releaseDeck`).
addEventListener('pagehide', () => {
  for (const u of [uiA, uiB]) if (u.deck) releaseDeck(u.deck);
});

// ------------------------------------------------------------------ frame loop

function frame(): void {
  uiA.frame();
  uiB.frame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// The acceptance harness's hand (tests/browser): the live objects, read-only by
// convention. Never a product surface.
declare global {
  interface Window {
    __syrup?: {
      ctx: AudioContext;
      decks: () => { a: DeckController | null; b: DeckController | null };
      fader: Crossfader;
      booted: Promise<void>;
    };
  }
}
window.__syrup = { ctx, decks: () => ({ a: uiA.deck, b: uiB.deck }), fader, booted: bootAll };
