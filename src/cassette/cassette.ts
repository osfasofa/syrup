// The cassette (CHARTER.md §2.3): the third transport, and the only way a
// take exists. It records the MIX — both decks through the crossfader, plus
// the input bus — at 1×, with its stock printed on the way in. It plays back
// through the same rate detents as a platter, so a slowed mix can be slowed
// again: the second generation of the historical chain.
//
// One record button. From stopped it starts a new take on fresh tape; from
// rolling it punches in at the playhead and sums onto what is there. Pressing
// it again punches out. A refusal to record is never silent.
import type { DeckController } from '@sk/audio/deck';
import { BLOCK_FRAMES, XPORT } from '@sk/audio/tape-fmt.gen';
import { deleteTakes } from '@sk/storage/db';
import { groupTakes, nextFreeFrame, STOCK_NAMES, type TakeGroup } from './takes';

export interface CassetteHost {
  resume(): void;
  error(msg: string): void;
  fmtTime(frames: number, sr: number): string;
  /** Cut take `i` to a deck as a dub plate. */
  cut(i: number, deck: 'a' | 'b'): void;
  /** A new take has landed on the tape (its group index). */
  onTake?(i: number, g: TakeGroup): void;
  /** The share state of take group `g`, as a short label, or '' for none. */
  shareLabel?(g: TakeGroup): string;
}

/** The drag type a take row carries to a deck. */
export const TAKE_DRAG = 'application/x-syrup-take';

export class Cassette {
  deck: DeckController | null = null;
  private groups: TakeGroup[] = [];
  private rate = 1;
  private wasRecording = false;
  private announced = false;
  private playingTo = -1; // frame at which a take's playback stops
  /** Loop the take that is playing — the dub-tape mode. */
  private looping = false;
  private playingGroup: TakeGroup | null = null;
  private readonly recBtn: HTMLButtonElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly statusEl: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly meterEl: HTMLElement;
  private readonly takesEl: HTMLOListElement;
  private readonly emptyEl: HTMLElement;
  private readonly stockSel: HTMLSelectElement;
  private readonly rateBtns: HTMLButtonElement[];

  constructor(root: HTMLElement, private readonly host: CassetteHost) {
    const q = <T extends HTMLElement>(sel: string): T => {
      const e = root.querySelector<T>(sel);
      if (e === null) throw new Error(`cassette is missing ${sel}`);
      return e;
    };
    this.recBtn = q<HTMLButtonElement>('#rec');
    this.playBtn = q<HTMLButtonElement>('.play');
    this.statusEl = q('.status');
    this.counterEl = q('.counter');
    this.meterEl = q('.meter');
    this.takesEl = q<HTMLOListElement>('.takes');
    this.emptyEl = q('.empty');
    this.stockSel = q<HTMLSelectElement>('.stock');
    this.rateBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-rate]'));

    this.recBtn.addEventListener('click', () => this.toggleRecord());
    this.playBtn.addEventListener('click', () => {
      const d = this.deck;
      if (!d) return;
      this.host.resume();
      const s = d.status();
      if (s.state === XPORT.ROLLING || s.state === XPORT.SPINUP) {
        d.stop();
      } else {
        this.playingTo = -1;
        d.speed(this.rate);
        d.play();
      }
    });
    q<HTMLButtonElement>('.stop').addEventListener('click', () => this.deck?.stop());
    const loopBtn = q<HTMLButtonElement>('.cloop');
    loopBtn.addEventListener('click', () => {
      this.looping = !this.looping;
      loopBtn.classList.toggle('on', this.looping);
      this.applyLoop();
    });
    this.stockSel.addEventListener('change', () => this.deck?.setStock(Number(this.stockSel.value)));
    for (const b of this.rateBtns) {
      b.addEventListener('click', () => {
        this.rate = Number(b.dataset['rate']);
        for (const o of this.rateBtns) o.classList.toggle('on', o === b);
        this.deck?.speed(this.rate);
      });
    }
  }

  attach(deck: DeckController): void {
    this.deck = deck;
    // The cassette does NOT pass its input through: the decks reach the
    // speakers directly and the input sources through their own `hear`
    // gain, so what is heard and what is recorded can differ on purpose.
    deck.monitor(false);
    this.stockSel.value = String(deck.tape.stockId);
    void this.refresh();
  }

  private isRecording(): boolean {
    return this.deck?.status().recording === true;
  }

  private toggleRecord(): void {
    const d = this.deck;
    if (!d) return;
    this.host.resume();
    if (this.isRecording()) {
      d.recordStop();
      return;
    }
    const s = d.status();
    const rolling = s.state === XPORT.ROLLING || s.state === XPORT.SPINUP;
    if (!rolling) {
      // A new take on fresh tape, block-aligned after the last one.
      d.stop();
      const start = Math.ceil(nextFreeFrame(this.groups) / BLOCK_FRAMES) * BLOCK_FRAMES;
      if (d.tape.lengthFrames - start < d.tape.sampleRate) {
        this.host.error('the cassette is full — delete a take to record more');
        return;
      }
      d.seek(start);
      d.speed(1);
    }
    // A take loop would wrap the punch-in; the cassette records straight.
    this.playingGroup = null;
    d.setLoop(0, 0, false);
    // rolling: punch in at the playhead and sum — tape physics.
    d.arm(0b0001);
    d.record(0);
    void this.verifyPunch(d);
  }

  /** The deck refuses REC_START silently in one case (tape rate ≠ context
   * rate); "nothing happened" must become words. */
  private async verifyPunch(d: DeckController): Promise<void> {
    for (let i = 0; i < 12; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      d.tick();
      if (d.status().recording) return;
    }
    this.host.error(
      d.tape.sampleRate !== d.status().sampleRate
        ? `recording is unavailable: this cassette runs at ${String(d.tape.sampleRate)} Hz but audio is at ${String(d.status().sampleRate)} Hz — reopen the app to relink them`
        : 'recording did not start — try again',
    );
  }

  async refresh(): Promise<void> {
    const d = this.deck;
    if (!d) return;
    const before = new Set(this.groups.map((g) => `${String(g.start)}-${String(g.stop)}`));
    this.groups = groupTakes(await d.listTakes());
    this.render();
    // New groups (not seen before this refresh) are announced once.
    if (this.announced) {
      this.groups.forEach((g, i) => {
        const k = `${String(g.start)}-${String(g.stop)}`;
        if (!before.has(k)) this.host.onTake?.(i, g);
      });
    }
    this.announced = true;
  }

  /** Re-render the rows (share labels changed). */
  repaint(): void {
    this.render();
  }

  get takes(): readonly TakeGroup[] {
    return this.groups;
  }

  private render(): void {
    const d = this.deck;
    if (!d) return;
    this.takesEl.textContent = '';
    this.emptyEl.hidden = this.groups.length > 0;
    const sr = d.tape.sampleRate;
    this.groups.forEach((g, i) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = `take ${String(i + 1)}`;
      const meta = document.createElement('span');
      meta.className = 'meta';
      const share = this.host.shareLabel?.(g) ?? '';
      meta.textContent = `${this.host.fmtTime(g.stop - g.start, sr)} · ${STOCK_NAMES[g.stock] ?? '?'}${g.layers > 1 ? ` · ${String(g.layers)} layers` : ''}${share ? ` · ${share}` : ''}`;
      const verbs = document.createElement('span');
      verbs.className = 'verbs';
      const mk = (label: string, fn: (btn: HTMLButtonElement) => void): HTMLButtonElement => {
        const b = document.createElement('button');
        b.textContent = label;
        b.addEventListener('click', () => fn(b));
        verbs.appendChild(b);
        return b;
      };
      mk('play', () => this.playTake(g));
      mk('export', (b) => void this.exportTake(g, i, b));
      mk('delete', () => void this.deleteTake(g));
      // Cut to a deck: the buttons for a thumb, the drag for a mouse.
      const cut = document.createElement('span');
      cut.className = 'cut-to';
      cut.title = 'cut this take to a deck as a dub plate — or drag the row onto one';
      for (const which of ['a', 'b'] as const) {
        const b = document.createElement('button');
        b.textContent = `→ ${which.toUpperCase()}`;
        b.addEventListener('click', () => this.host.cut(i, which));
        cut.appendChild(b);
      }
      li.draggable = true;
      li.addEventListener('dragstart', (e) => {
        e.dataTransfer?.setData(TAKE_DRAG, String(i));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
        li.classList.add('dragging');
      });
      li.addEventListener('dragend', () => li.classList.remove('dragging'));
      li.append(name, meta, verbs, cut);
      this.takesEl.appendChild(li);
    });
  }

  /** The take that is playing cycles when loop is lit; runs to its end otherwise. */
  private applyLoop(): void {
    const d = this.deck;
    const g = this.playingGroup;
    if (!d) return;
    if (g && this.looping) {
      d.setLoop(g.start, g.stop, true);
      this.playingTo = -1;
    } else {
      d.setLoop(g?.start ?? 0, g?.stop ?? 0, false);
      this.playingTo = g ? g.stop : -1;
    }
  }

  private playTake(g: TakeGroup): void {
    const d = this.deck;
    if (!d || this.isRecording()) return;
    this.host.resume();
    d.stop();
    d.seek(g.start);
    d.speed(this.rate);
    this.playingGroup = g;
    this.applyLoop();
    d.play();
  }

  private async exportTake(g: TakeGroup, i: number, btn: HTMLButtonElement): Promise<void> {
    const d = this.deck;
    if (!d) return;
    btn.disabled = true;
    btn.textContent = 'rendering…';
    try {
      const r = await d.exportWav(g.start, g.stop);
      const blob = new Blob([r.wav], { type: 'audio/wav' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `prometheizz take ${String(i + 1)}.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
      this.statusEl.textContent = r.reduced ? 'exported — the limiter touched it' : 'exported — bit-clean';
    } catch (err) {
      this.host.error(err instanceof Error ? err.message : String(err));
    } finally {
      btn.disabled = false;
      btn.textContent = 'export';
    }
  }

  /**
   * Render take `i` through the limiter as a file — the acetate. The name is
   * what the deck will show.
   */
  async plate(i: number): Promise<File | null> {
    const d = this.deck;
    const g = this.groups[i];
    if (!d || !g) return null;
    const r = await d.exportWav(g.start, g.stop);
    return new File([r.wav], `dub plate ${String(i + 1)}.wav`, { type: 'audio/wav' });
  }

  private async deleteTake(g: TakeGroup): Promise<void> {
    const d = this.deck;
    if (!d || this.isRecording()) return;
    await d.erase(g.track, g.start, g.stop);
    await deleteTakes(d.db, g.ids);
    await this.refresh();
  }

  frame(): void {
    const d = this.deck;
    if (!d) return;
    d.tick();
    const s = d.status();
    this.counterEl.textContent = this.host.fmtTime(s.pos, s.sampleRate);
    const rolling = s.state === XPORT.ROLLING || s.state === XPORT.SPINUP;
    this.playBtn.classList.toggle('on', rolling);
    this.recBtn.classList.toggle('on', s.recording);
    const bar = this.meterEl.firstElementChild as HTMLElement | null;
    if (bar) bar.style.width = `${String(Math.min(100, s.outPeak * 100))}%`;
    this.meterEl.classList.toggle('hot', s.outPeak > 0.98);
    if (this.playingTo >= 0 && rolling && s.pos >= this.playingTo) {
      this.playingTo = -1;
      d.stop();
    }
    this.statusEl.textContent = s.dead
      ? 'the audio engine died — reload'
      : s.recording
        ? '● recording the mix'
        : rolling
          ? `playing ${Math.abs(s.speed).toFixed(2)}×`
          : this.statusEl.textContent.startsWith('exported')
            ? this.statusEl.textContent
            : 'stopped';
    // A take that just closed lands as a commit a moment later (the worker
    // drains the tail, then the journal commit). Refresh twice on the edge:
    // once soon, once after the commit has surely landed.
    if (this.wasRecording && !s.recording) {
      setTimeout(() => void this.refresh(), 300);
      setTimeout(() => void this.refresh(), 1500);
    }
    this.wasRecording = s.recording;
  }
}
