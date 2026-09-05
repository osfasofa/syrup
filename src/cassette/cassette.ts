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
import { Picker } from '../ui/picker';
import { Strip } from './strip';
import { formatPosition, positionAt, snapFrame, TapTempo, type TempoStore } from '../tempo/tempo';

export interface CassetteHost {
  resume(): void;
  error(msg: string): void;
  fmtTime(frames: number, sr: number): string;
  /** Cut a take: it becomes a plate in the crate. `trackMask` picks what is summed. */
  cut(g: TakeGroup, name: string, deck: DeckController, trackMask: number): Promise<void>;
}

export class Cassette {
  deck: DeckController | null = null;
  private groups: TakeGroup[] = [];
  private rate = 1;
  private wasRolling = false;
  private lastGeneration = -1;
  private scrubbing = false;
  private stickyPlay = false;
  /** Which track ● records onto. All four play. */
  private track = 0;
  private announced = false;
  private playingTo = -1; // frame at which a take's playback stops
  /** Loop the take that is playing — the dub-tape mode. */
  private looping = false;
  private playingGroup: TakeGroup | null = null;
  private readonly recBtn: HTMLButtonElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly statusEl: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly barsEl: HTMLElement;
  private readonly bpmInput: HTMLInputElement;
  private readonly meterEl: HTMLElement;
  private readonly picker: Picker<TakeGroup>;
  private readonly strip: Strip;
  private readonly stockSel: HTMLSelectElement;
  private readonly rateBtns: HTMLButtonElement[];
  private loopBtnEl: HTMLButtonElement | null = null;

  constructor(
    root: HTMLElement,
    private readonly host: CassetteHost,
    private readonly tempo: TempoStore,
  ) {
    const q = <T extends HTMLElement>(sel: string): T => {
      const e = root.querySelector<T>(sel);
      if (e === null) throw new Error(`cassette is missing ${sel}`);
      return e;
    };
    this.recBtn = q<HTMLButtonElement>('#rec');
    this.playBtn = q<HTMLButtonElement>('.play');
    this.statusEl = q('.status');
    this.counterEl = q('.counter');
    this.barsEl = q('.bars');
    this.meterEl = q('.meter');
    // The strip: brackets set the loop; the loop button lights it.
    this.strip = new Strip(q<HTMLCanvasElement>('.cstrip'), {
      onLoop: (inF, outF) => {
        const d = this.deck;
        if (!d) return;
        d.setLoop(inF, outF, this.looping);
        this.playingTo = -1; // a hand-set loop is the region now, not the take's end
      },
      onSeek: (f) => {
        const d = this.deck;
        if (!d || this.isRecording()) return;
        d.seek(f);
      },
      // Scrubbing is the record's gesture on tape: the hand owns the speed;
      // play is sticky, so a tape that was playing goes back to 1× when the
      // hand lets go, and a tape that was stopped stops again.
      onGrab: () => {
        const d = this.deck;
        if (!d || this.isRecording()) return;
        this.host.resume();
        const st = d.status().state;
        this.stickyPlay = st === XPORT.ROLLING || st === XPORT.SPINUP;
        this.scrubbing = true;
        if (st === XPORT.STOPPED || st === XPORT.BRAKING) d.play();
        d.speed(0);
      },
      onScrub: (r) => {
        const d = this.deck;
        if (!d || !this.scrubbing) return;
        d.speed(r * this.rate);
      },
      onRelease: () => {
        const d = this.deck;
        if (!d || !this.scrubbing) return;
        this.scrubbing = false;
        if (this.stickyPlay) d.speed(this.rate);
        else {
          d.stop();
          d.speed(this.rate);
        }
      },
    });
    this.picker = new Picker<TakeGroup>(q('.takes'), (g) => `${String(g.start)}-${String(g.stop)}`, 'no takes yet — the mix is recorded here, grime and all');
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
    // Winding: hold rew or ffw and the tape runs at the deck's full 2x that
    // way; let go and it goes back to what it was doing (owner, 2026-08-30:
    // dragging the strip across minutes of tape is no way to rewind).
    const windBtn = (sel: string, dir: 1 | -1): void => {
      const b = q<HTMLButtonElement>(sel);
      let was: { rolling: boolean } | null = null;
      const start = (e: PointerEvent): void => {
        e.preventDefault();
        const d = this.deck;
        if (!d || this.isRecording() || was) return;
        this.host.resume();
        const st = d.status();
        was = { rolling: st.state === XPORT.ROLLING || st.state === XPORT.SPINUP };
        this.playingTo = -1;
        if (!was.rolling) d.play();
        d.speed(dir * 2);
        b.classList.add('on');
        try {
          b.setPointerCapture(e.pointerId);
        } catch {
          /* synthetic */
        }
      };
      const end = (): void => {
        const d = this.deck;
        if (!d || !was) return;
        if (was.rolling) d.speed(this.rate);
        else d.stop();
        was = null;
        b.classList.remove('on');
      };
      b.addEventListener('pointerdown', start);
      b.addEventListener('pointerup', end);
      b.addEventListener('pointercancel', end);
      b.addEventListener('lostpointercapture', end);
    };
    windBtn('.rew', -1);
    windBtn('.ffw', 1);
    // The track ● records onto. Playback is all four at unity — the
    // platform's deck sums them with no per-track level yet (its T-037).
    for (const b of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-track]'))) {
      b.addEventListener('click', () => {
        this.track = Number(b.dataset['track']);
        for (const o of root.querySelectorAll<HTMLButtonElement>('[data-track]')) o.classList.toggle('on', o === b);
        if (this.isRecording()) this.deck?.arm(1 << this.track); // a moving punch: the next block lands here
      });
    }
    // Tempo: bpm by −/+, typed, or tapped; bar 1 at the head; snap on or
    // off. The strip draws the grid and snaps its brackets to it.
    this.strip.setTempo(tempo.get());
    tempo.onChange((t) => {
      this.strip.setTempo(t);
      this.bpmInput.value = String(t.bpm);
    });
    this.bpmInput = q<HTMLInputElement>('.bpm');
    this.bpmInput.value = String(tempo.get().bpm);
    this.bpmInput.addEventListener('change', () => tempo.set({ bpm: Number(this.bpmInput.value) }));
    q<HTMLButtonElement>('.bpm-down').addEventListener('click', () => tempo.set({ bpm: tempo.get().bpm - 1 }));
    q<HTMLButtonElement>('.bpm-up').addEventListener('click', () => tempo.set({ bpm: tempo.get().bpm + 1 }));
    const tapper = new TapTempo();
    q<HTMLButtonElement>('.bpm-tap').addEventListener('click', () => {
      const bpm = tapper.tap();
      if (bpm !== null) tempo.set({ bpm });
    });
    q<HTMLButtonElement>('.bar-one').addEventListener('click', () => {
      const d = this.deck;
      if (d) tempo.set({ origin: d.status().pos });
    });
    const snapBtn = q<HTMLButtonElement>('.snap');
    snapBtn.classList.toggle('on', this.strip.snap);
    snapBtn.addEventListener('click', () => {
      this.strip.snap = !this.strip.snap;
      snapBtn.classList.toggle('on', this.strip.snap);
    });
    /** The head, on the beat when snapping. */
    const headAt = (d: DeckController): number => {
      const at = d.status().pos;
      return this.strip.snap ? Math.max(0, Math.min(d.tape.lengthFrames, snapFrame(tempo.get(), at, d.tape.sampleRate))) : at;
    };
    const loopBtn = q<HTMLButtonElement>('.cloop');
    this.loopBtnEl = loopBtn;
    // In / out: the loop's points, set at the head — the strip's brackets by
    // button (or at the pointer, from the strip's context menu). `out`
    // engages the loop. `cut loop` makes a plate of the region.
    q<HTMLButtonElement>('.mark-in').addEventListener('click', () => {
      const d = this.deck;
      if (d) this.markInAt(headAt(d));
    });
    q<HTMLButtonElement>('.mark-out').addEventListener('click', () => {
      const d = this.deck;
      if (d) this.markOutAt(headAt(d));
    });
    q<HTMLButtonElement>('.cut-loop').addEventListener('click', (e) => {
      const d = this.deck;
      const b = e.currentTarget as HTMLButtonElement;
      if (!d || d.tape.loop.out <= d.tape.loop.in) {
        this.host.error('set a loop first — in and out, or the brackets on the strip');
        return;
      }
      const g: TakeGroup = {
        track: this.track,
        start: d.tape.loop.in,
        stop: d.tape.loop.out,
        layers: 1,
        tsMs: Date.now(),
        stock: d.tape.stockId,
        ids: [],
      };
      this.cutWith(b, g, `loop ${this.host.fmtTime(g.stop - g.start, d.tape.sampleRate)}`, d, 0xf);
      b.textContent = 'cut loop';
    });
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
    // Recording with the loop engaged is the layering gesture: the engine
    // wraps at the seam and re-punches, one take per lap (platform 7c5eea4).
    // rolling: punch in at the playhead and sum — tape physics.
    d.arm(1 << this.track);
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
    // A take that just landed is the one you want under your thumb.
    if (this.announced) {
      for (const g of this.groups) {
        const k = `${String(g.start)}-${String(g.stop)}`;
        if (!before.has(k)) this.picker.choose(k);
      }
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
    const sr = d.tape.sampleRate;
    this.picker.set(
      this.groups.map((g, i) => ({
        value: g,
        name: `take ${String(i + 1)}`,
        details: `track ${String(g.track + 1)} · ${this.host.fmtTime(g.stop - g.start, sr)} · ${STOCK_NAMES[g.stock] ?? '?'}${g.layers > 1 ? ` · ${String(g.layers)} layers` : ''}`,
        verbs: [
          { label: this.playingGroup === g && this.isRolling() ? 'stop' : 'play', run: () => this.playTake(g) },
          {
            label: 'cut',
            run: (b) => this.cutWith(b, g, `take ${String(i + 1)}`, d, 0xf),
          },
          {
            label: 'cut track',
            run: (b) => this.cutWith(b, g, `take ${String(i + 1)} · track ${String(g.track + 1)}`, d, 1 << g.track),
          },
          { label: 'forget', run: () => void this.deleteTake(g) },
        ],
      })),
    );
  }

  /** Cut: the whole mix of the region, or one track of it. */
  private cutWith(b: HTMLButtonElement, g: TakeGroup, name: string, d: DeckController, mask: number): void {
    const label = b.textContent ?? '';
    b.disabled = true;
    b.textContent = 'cutting…';
    void this.host
      .cut(g, name, d, mask)
      .catch((err: unknown) => this.host.error(err instanceof Error ? err.message : String(err)))
      .finally(() => {
        b.disabled = false;
        b.textContent = label;
        this.render();
      });
  }

  private isRolling(): boolean {
    const st = this.deck?.status().state;
    return st === XPORT.ROLLING || st === XPORT.SPINUP;
  }

  /** The take that is playing cycles when loop is lit; runs to its end otherwise. */
  private applyLoop(): void {
    const d = this.deck;
    const g = this.playingGroup;
    if (!d) return;
    // The region is the take's when a take was just chosen; otherwise
    // whatever the brackets say — a loop set by hand on the strip.
    const region = g ?? (d.tape.loop.out > d.tape.loop.in ? { start: d.tape.loop.in, stop: d.tape.loop.out } : null);
    if (region && this.looping) {
      d.setLoop(region.start, region.stop, true);
      this.playingTo = -1;
    } else {
      d.setLoop(region?.start ?? 0, region?.stop ?? 0, false);
      this.playingTo = g ? g.stop : -1;
    }
  }

  private playTake(g: TakeGroup): void {
    const d = this.deck;
    if (!d || this.isRecording()) return;
    this.host.resume();
    if (this.playingGroup === g && this.isRolling()) {
      d.stop();
      this.render();
      return;
    }
    d.stop();
    d.seek(g.start);
    d.speed(this.rate);
    this.playingGroup = g;
    this.applyLoop();
    d.play();
  }

  private async deleteTake(g: TakeGroup): Promise<void> {
    const d = this.deck;
    if (!d || this.isRecording()) return;
    await d.erase(g.track, g.start, g.stop);
    await deleteTakes(d.db, g.ids);
    await this.refresh();
  }

  /** Loop in at a frame; the out stays if it is past it, else the tape's end. */
  markInAt(at: number): void {
    const d = this.deck;
    if (!d) return;
    const out = d.tape.loop.out > at + d.tape.sampleRate * 0.05 ? d.tape.loop.out : d.tape.lengthFrames;
    this.playingGroup = null;
    d.setLoop(at, out, this.looping);
  }

  /** Loop out at a frame, and the loop is on; the in stays if before it, else the start. */
  markOutAt(at: number): void {
    const d = this.deck;
    if (!d) return;
    const inF = d.tape.loop.in < at - d.tape.sampleRate * 0.05 ? d.tape.loop.in : 0;
    this.playingGroup = null;
    this.looping = true;
    this.loopBtnEl?.classList.add('on');
    d.setLoop(inF, at, true);
    this.playingTo = -1;
  }

  /** The head, to a frame. */
  seekTo(frame: number): void {
    const d = this.deck;
    if (!d) return;
    this.playingGroup = null;
    d.seek(Math.max(0, Math.min(d.tape.lengthFrames, Math.round(frame))));
  }

  /** The tape frame under a screen x on the strip; null with no tape. */
  frameAtClient(clientX: number): number | null {
    return this.deck ? this.strip.frameAtClient(clientX) : null;
  }

  /** One line for the tickler. */
  get tickerText(): string {
    return `${this.statusEl.textContent ?? ''} · ${this.barsEl.textContent ?? ''}`;
  }

  frame(nowMs = performance.now()): void {
    const d = this.deck;
    if (!d) return;
    d.tick();
    this.strip.frame(d, nowMs);
    const s = d.status();
    this.counterEl.textContent = this.host.fmtTime(s.pos, s.sampleRate);
    this.barsEl.textContent = formatPosition(positionAt(this.tempo.get(), s.pos, s.sampleRate));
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
    // Every take, edit and undo bumps the deck's generation — including a
    // take that closed at a loop seam while the record ran on. Refresh on it.
    if (s.generation !== this.lastGeneration) {
      this.lastGeneration = s.generation;
      void this.refresh();
    }
    if (rolling !== this.wasRolling) {
      this.wasRolling = rolling;
      this.render();
    }
  }
}
