// SYRUP — branded Prometheizz on the surface — two turntables and a cassette in a browser. S1: two decks boot from
// the pinned platform, each takes a dropped WAV and plays it slowed with the
// pitch following, and one crossfader sits between them — the doubles gesture
// (the same record on both, one a beat behind) is now possible. The charter
// (CHARTER.md) binds this file; tests/node/charter.test.mjs enforces it.

import type { DeckController, DeckStatus } from '@sk/audio/deck';
import { XPORT } from '@sk/audio/tape-fmt.gen';
import { bootDeck, claimPage, makeContext, releaseDeck } from './decks/boot';
import { printFile } from './decks/print';
import { DECK_A, DECK_B, DECK_C, DECK_L } from './decks/profiles';
import { Listener } from './listener/listener';
import { Cassette } from './cassette/cassette';
import { clampBpm, TempoStore } from './tempo/tempo';
import { MetronomePane } from './tempo/pane';
import { KIND_MINT, Session, deviceName, setDeviceName, type Choice, type MarksData, type TakeData } from './spool/session';
import { SharePipeline } from './share/pipeline';
import { fetchTakeWav, Incoming } from './share/incoming';
import { Crate, crateKey, type CrateItem } from './plates/crate';
import { hasMarks, loadMarks, saveMarks, type LoopMarks } from './plates/tape-marks';
import { encodeWav, MemoRecorder, memoToWav } from './spool/memo';
import { SessionTape } from './spool/stape';
import { clearIntent, intents, markIntent } from './share/intent';
import { colorOf } from './ui/who';
import { Tickler, type TickSeg } from './ui/tickler';
import { Spindle } from './ui/spindle';
import { generateCode, newSpool, openSpool, type Entry, type Spool } from 'spools';
import { NoticeTape } from './ui/noticetape';
import { LanesView } from './world/lanes';
import { RecordView } from './world/record';
import type { PeekModel } from './world/record';
import type { TapestryModel, TapestryView, WalkTarget } from './world/tapestry-model';
import { deskLinks, forgetLink, labelLink, readMeta, rememberLink, writeMeta } from './spool/links';
import { sha256 } from './share/sha';
import { cutPlate } from './plates/cut';
import { deletePlate, type Plate, plateAudio, putPlate, updatePlate } from './plates/store';
import type { BankRecord } from './plates/bank';
import { Picker } from './ui/picker';
import { PlatePlayer } from './plates/player';
import { defaultLayout, leaves, loadLayout, move, render as renderLayout, resetLayout, saveLayout, zoneAt, type LayoutState, type Zone } from './ui/layout';
import { MenuBar, onContext, openAt, rowsMenu, type MenuItem } from './ui/menu';
import { applyRack, EMPTY_MEM, isPolicy, loadRackMem, onMove, parseRack, POLICIES, resolve, sameRack, saveRackMem, snapshot, type RackMem, type RackPolicy, type RackPreset, type RoomRack, type Source } from './ui/rack';

/** The drag type the crate's chosen item carries to a deck. */
const PLATE_DRAG = 'application/x-syrup-plate';
import type { TakeGroup } from './cassette/takes';
import { Sources } from './input/sources';
import type { Dest, Input } from './input/patch';
import { Crossfader } from './mixer/crossfader';
import { type GrooveMark, Platter } from './platter/platter';
import { clampPivot } from './platter/arm';
import { RecordStrip, type StripMark } from './platter/rstrip';
import { waveformOf } from './platter/waveform';
import { SPEED_MAX } from '@sk/audio/tape-fmt.gen';

/** How fast a HAND may spin the record — flings, drags, the strip's scrub.
 *  The tape itself still tops out at the engine's ±SPEED_MAX (2x, upstream
 *  T-034 territory): past that the platter turns and the sound rides the
 *  ceiling. Owner, 2026-08-31: the drag's reach doubles to 4x. */
const SCRATCH_MAX = 4;

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (e === null) throw new Error(`missing #${id}`);
  return e as T;
}

// Mode consts live at the TOP on purpose: they were once declared ~3.9k lines
// down while functions defined far earlier closed over them — safe only because
// nothing ran during module eval. Hoisted so reordering can never TDZ-crash.
// BASIC mode: the session app alone (owner, 2026-08-31 — "the default
// version is just going to be the session chat"). Default is basic; the
// whole instrument sits behind the toggle (or ?mode=full on the link).
const MODE_KEY = 'syrup.mode.v1';
const urlMode = new URLSearchParams(location.search).get('mode');
if (urlMode === 'full' || urlMode === 'basic') {
  try {
    localStorage.setItem(MODE_KEY, urlMode);
  } catch {
    /* fine */
  }
}
let storedMode: string | null = null;
try {
  storedMode = localStorage.getItem(MODE_KEY);
} catch {
  /* fine */
}
// The instrument is the front door (owner, 2026-09-04): the page opens as
// the whole desk. The session app — the chat, the rooms, the playable
// floor — is still whole behind `just the session` / ?mode=basic.
const basic = (urlMode ?? storedMode ?? 'full') !== 'full';
document.body.classList.toggle('basic', basic);

const narrowQuery = matchMedia('(max-width: 61.99rem)');
/** The harness can force the phone layout on a desk (tests/browser). */
let forcePaged: boolean | null = null;
const narrow = { get matches(): boolean { return basic || (forcePaged ?? narrowQuery.matches); } };

function fmtTime(frames: number, sr: number): string {
  const s = Math.max(0, frames) / sr;
  const m = Math.floor(s / 60);
  return `${String(m)}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
}

const errEl = el('err');

// One context, created suspended and pinned to deck A's tape rate; gestures
// only ever resume it. Both decks share it — the deck records only at its
// tape's own rate, and two tapes at two rates cannot both be right.
//
// S-001: this is the module's ONE top-level await, and it can starve — the
// dying page's storage (an IndexedDB connection, an OPFS handle) is not
// always released by the time a reload boots the next page, and the wait is
// silent and forever. The watchdog gives the boot BOOT_PATIENCE; a reload
// then reloads ONCE more on its own (the stale holder is gone by then); a
// fresh visit, or a second starvation, gets an honest line to tap instead
// of a dead page. A boot that merely finishes late heals the page.
const BOOT_PATIENCE_MS = 10000;
const BOOT_RETRY_KEY = 'syrup.bootretry.v1';
const bootWatch = window.setTimeout(() => {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const cameBack = nav?.type === 'reload' || nav?.type === 'back_forward';
  let retried = false;
  try {
    retried = sessionStorage.getItem(BOOT_RETRY_KEY) === '1';
    if (cameBack && !retried) sessionStorage.setItem(BOOT_RETRY_KEY, '1');
  } catch {
    /* fine — no guard means no auto-reload, only the tap line below */
    retried = true;
  }
  if (cameBack && !retried) {
    location.reload();
    return;
  }
  const n = document.createElement('div');
  n.id = 'bootstall';
  n.textContent = 'the deck is stuck waking — tap to reload';
  n.style.cssText =
    'position:fixed;left:0;right:0;bottom:0;z-index:99;padding:0.8rem;text-align:center;background:#1a1a1add;color:#e0a53d;cursor:pointer';
  n.addEventListener('click', () => {
    location.reload();
  });
  document.body.appendChild(n);
}, BOOT_PATIENCE_MS);

const ctx = await makeContext(DECK_A);
clearTimeout(bootWatch);
try {
  sessionStorage.removeItem(BOOT_RETRY_KEY);
} catch {
  /* fine */
}
document.getElementById('bootstall')?.remove();
void ctx.suspend();

function resume(): void {
  if (ctx.state !== 'running') void ctx.resume();
}
// Any touch on the page is the gesture that may resume the context; nothing
// else ever does. A file picked or dropped after that first touch then boots
// audio without a second ceremony.
document.addEventListener('pointerdown', resume, { passive: true });
// Typing is being here too: a keyboard-only visitor still wakes the audio.
document.addEventListener('keydown', resume, { passive: true });

// ------------------------------------------------------------------ the fader

// The signal path, fixed: decks → crossfader → the speakers, and the same
// mix → the cassette; the input bus (mic, tab) → the cassette, and → the
// speakers only through the `hear` gain. So the cassette always records
// the mix plus the inputs, while what you hear of the inputs is a choice —
// off by default, because an open mic over speakers feeds back.
const fader = new Crossfader(ctx);
fader.out.connect(ctx.destination);
const sources = new Sources(ctx);
sources.monitor.connect(ctx.destination);
// In 1 is the floor (SOFA.md §2): the crossfader's mix into the console,
// where its `record` and `send` switches decide where it goes. The speakers
// still hear it directly — the floor is the instrument you are playing.
fader.out.connect(sources.inputs.in1);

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
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      /* a synthetic pointer has no capture; the release listeners still fire */
    }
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

const STYLUS_KEY = 'syrup.stylus';
/** The arm's pivot, per deck; and the camera on the arm, per deck. */
const ARM_KEY = 'syrup.arm';
const CAMERA_KEY = 'syrup.camera';
const HAND_KEY = 'syrup.groove-hand';
const SLINKY_KEY = 'syrup.slinky';
const RECORD_KEY = 'syrup.record';
const VIEW_KEY = 'syrup.view';
const LAYOUT_KEY = 'syrup.decklayout';

/** What became of a put: the print ran, or the deck honestly declined. */
export type PutResult = 'printed' | 'no-deck' | 'mid-print' | 'failed';
class DeckUI {
  deck: DeckController | null = null;
  readonly platter: Platter;
  /** The record's own tempo, for chop lengths. The crate's records say; a drop is assumed 90. */
  bpm = 90;
  /** Where a chop's beat comes from: the page's tempo (in real time, through
   *  the platter's rate) or the record's own (in the record's time). */
  private chopSource: 'page' | 'own' = 'page';
  private readonly ownBpm: HTMLInputElement;
  private readonly slinkyIn: HTMLInputElement;
  private readonly cameraIn: HTMLInputElement;
  private readonly cameraV: HTMLButtonElement;
  /** Four loops kept on the record, in record frames (from the clip's start). */
  private loops: ({ in: number; out: number } | null)[] = [null, null, null, null];
  /** Which slot's loop is on, if one is. */
  private loopOn = -1;
  /** A loop-in set at the head, waiting for its out. */
  private pendingIn: number | null = null;
  /** The record's identity, so its loops come back with it. */
  private recordKey: string | null = null;
  private readonly slotBtns: HTMLButtonElement[];
  /** The record as a strip — the deck's other view. */
  private readonly rstrip: RecordStrip;
  private stripView = false;
  private readonly tableEl: HTMLElement;
  private readonly rstripEl: HTMLCanvasElement;
  private readonly linBtn: HTMLButtonElement;
  private readonly loutBtn: HTMLButtonElement;
  private readonly slinkyV: HTMLButtonElement;
  private readonly chopSrcBtn: HTMLButtonElement;
  /** The platter's speed, rpm. */
  private rpm = 45;
  /** The record's own speed, rpm — what it was cut at. A dub plate is cut at 45. */
  private origin = 45;
  /** The trim: a few percent on top of the rate, from the slider. */
  private trim = 0;
  private reversed = false;
  /** What the end of the record does: wrap to the start, or bounce back. */
  private mode: 'loop' | 'bounce' | 'beat' = 'loop';
  /** Beats a beat bounce's turn takes, from a beat: 0 is at once. */
  private turnBeats = 0;
  /** 0…1: a beat bounce that runs past the end, whips back and catches the beat. */
  private aggro = 0;
  private readonly aggroIn: HTMLInputElement;
  private readonly aggroV: HTMLButtonElement;
  /** The whip back under way: the flip's place and time, and the beat it must catch. */
  private catching: { pF: number; tF: number; v: number; beatF: number; period: number; start: number } | null = null;
  /** Bounce: which way the record is currently going, ±1. */
  private dir = 1;
  /** The record's latched loop, frames; null = the whole record. */
  private region: { in: number; out: number } | null = null;
  /** The hold modifier: the next chop latches instead of holding. */
  private hold = false;
  /** The chop button currently latched as the loop, if any. */
  private latched: HTMLButtonElement | null = null;
  private printing = false;
  private chop: { in: number; out: number } | null = null;
  private readonly root: HTMLElement;
  private readonly dropEl: HTMLElement;
  private readonly fileEl: HTMLInputElement;
  private readonly statusEl: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly meterEl: HTMLElement;
  private readonly motorBtn: HTMLButtonElement;
  private readonly modeBtn: HTMLButtonElement;
  private readonly revBtn: HTMLButtonElement;
  private readonly rateBtns: HTMLButtonElement[];
  private readonly originBtns: HTMLButtonElement[];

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
    this.motorBtn = q<HTMLButtonElement>('.motor');
    this.modeBtn = q<HTMLButtonElement>('.mode');
    this.revBtn = q<HTMLButtonElement>('.rev');
    this.rateBtns = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-rpm]'));
    this.originBtns = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-origin]'));

    // The platter owns the deck's speed. The deck rolls while anything moves
    // the platter and stops when the motor is off and the record has come to
    // rest — the platter, not a button, is the transport.
    this.platter = new Platter(q<HTMLCanvasElement>('.disc'), SCRATCH_MAX, {
      // The head set down on the groove: the record goes there — the one
      // position the platter ever writes, and by the hand, not the motor.
      onSeek: (u) => {
        const d = this.deck;
        const clip = d?.tape.clips[0]?.[0];
        if (d && clip && clip.stop > clip.start && !this.printing) d.seek(Math.round(clip.start + u * (clip.stop - clip.start)));
      },
      onPivot: (p) => {
        try {
          localStorage.setItem(`${ARM_KEY}.${id}`, JSON.stringify(p));
        } catch {
          /* fine */
        }
      },
      onSpeed: (r) => {
        const d = this.deck;
        if (!d || this.printing) return;
        // The deck brakes itself when the record runs off either end (its
        // wrap_and_clamp: position 0 going backwards, the tape's length going
        // forwards) and then sits STOPPED. The platter is the transport, so
        // when it asks for a speed the tape can honour from there — forward
        // with tape ahead, backward with tape behind — roll again. Never for
        // a speed that would only hit the same wall: that churns the state
        // machine every quantum.
        const s = d.status();
        const parked = s.state === XPORT.STOPPED || s.state === XPORT.BRAKING;
        const canRoll = (r > 0 && s.pos < s.lengthFrames) || (r < 0 && s.pos > 0);
        if (parked && canRoll && Math.abs(r) > 1e-3) d.play();
        d.speed(Math.max(-SPEED_MAX, Math.min(SPEED_MAX, r)));
      },
      onEngage: () => {
        if (!this.deck || this.printing) return;
        resume();
        const st = this.deck.status().state;
        if (st === XPORT.STOPPED || st === XPORT.BRAKING) this.deck.play();
      },
      onRest: () => {
        if (this.deck && !this.printing) this.deck.stop();
      },
    });

    this.dropEl.addEventListener('click', () => this.fileEl.click());
    this.fileEl.addEventListener('change', () => {
      const f = this.fileEl.files?.[0];
      if (f) void this.load(f).then((r) => this.saidNo(r));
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
      if (f) void this.load(f).then((r) => this.saidNo(r));
    });
    // A plate dragged from the crate lands anywhere on the card.
    const isPlate = (e: DragEvent): boolean => e.dataTransfer?.types.includes(PLATE_DRAG) === true;
    for (const ev of ['dragenter', 'dragover'] as const) {
      this.root.addEventListener(ev, (e) => {
        if (!isPlate(e)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        this.root.classList.add('plate-over');
      });
    }
    this.root.addEventListener('dragleave', (e) => {
      if (!this.root.contains(e.relatedTarget as Node | null)) this.root.classList.remove('plate-over');
    });
    this.root.addEventListener('drop', (e) => {
      if (!isPlate(e)) return;
      e.preventDefault();
      this.root.classList.remove('plate-over');
      const key = e.dataTransfer?.getData(PLATE_DRAG);
      if (key) this.onShelfDrop?.(key);
    });

    this.motorBtn.addEventListener('click', () => {
      if (!this.deck || this.printing) return;
      resume();
      this.platter.motor(!this.platter.state.on);
      this.motorBtn.classList.toggle('on', this.platter.state.on);
    });
    this.revBtn.addEventListener('click', () => {
      this.reversed = !this.reversed;
      this.dir = this.reversed ? -1 : 1;
      this.revBtn.classList.toggle('on', this.reversed);
      this.applySpeed();
    });
    // loop: the groove wraps — end to start, seamlessly, the deck's own loop
    // with its 3 ms seam. bounce: the record runs off the end and the motor
    // pulls it back the other way, through zero — the syrupy ping-pong. The
    // reversal is the motor's, so it is slow, and that is the point.
    // beat bounce: the same ping-pong, but it does not wait to run off the
    // end — it turns from a beat, so the beat is kept through the turn, and
    // the turn takes a whole number of beats (0 = at once). See beatTurn().
    // The tuning menu: everything that is a number to play with, folded
    // away so the deck stays a deck.
    const tuning = q('.tuning');
    const tuneBtn = q<HTMLButtonElement>('.tune');
    tuneBtn.addEventListener('click', () => {
      tuning.hidden = !tuning.hidden;
      tuneBtn.classList.toggle('on', !tuning.hidden);
    });
    this.aggroIn = q<HTMLInputElement>('.aggro-in');
    this.aggroV = q<HTMLButtonElement>('.aggro-v');
    const paintAggro = (): void => {
      this.aggroIn.value = String(Math.round(this.aggro * 100));
      this.aggroV.textContent = this.aggro.toFixed(2);
      this.aggroV.classList.toggle('on', this.aggro > 0);
    };
    this.aggroIn.addEventListener('input', () => {
      this.aggro = Number(this.aggroIn.value) / 100;
      paintAggro();
    });
    this.aggroV.addEventListener('click', () => {
      this.aggro = 0;
      paintAggro();
    });
    paintAggro();
    this.modeBtn.addEventListener('click', () => {
      this.catching = null;
      this.mode = this.mode === 'loop' ? 'bounce' : this.mode === 'bounce' ? 'beat' : 'loop';
      this.modeBtn.textContent = this.mode === 'beat' ? 'beat bounce' : this.mode;
      this.modeBtn.classList.toggle('on', this.mode !== 'loop');
      this.dir = this.reversed ? -1 : 1;
      this.applyRecordLoop();
      this.applySpeed();
    });
    for (const b of Array.from(this.root.querySelectorAll<HTMLButtonElement>('.turn-n'))) {
      b.addEventListener('click', () => {
        this.turnBeats = Number(b.dataset['turn']);
        for (const o of this.root.querySelectorAll<HTMLButtonElement>('.turn-n')) o.classList.toggle('on', o === b);
      });
    }
    // The rate is a ratio: the platter's rpm over the record's. A 45 on a
    // platter at 33 is 0.7407× — the screw. A 33 on a platter at 45 is 1.35×.
    for (const b of this.rateBtns) {
      b.addEventListener('click', () => {
        this.rpm = Number(b.dataset['rpm']);
        for (const o of this.rateBtns) o.classList.toggle('on', o === b);
        this.applySpeed();
      });
    }
    for (const b of this.originBtns) {
      b.addEventListener('click', () => {
        this.setOrigin(Number(b.dataset['origin']));
        this.applySpeed();
      });
    }
    // Trim: the pitch fader's job, on top of the detent. Multiplicative, so
    // 45→33 with −5 % is 0.7407 × 0.95. Tap the readout to zero it.
    // The strip view: the record flat beside a small platter. A hand on the
    // strip is the platter's hand; the lit loop's brackets drag; a double
    // tap puts the head. Zoom with −/+ or the wheel.
    this.tableEl = q('.table');
    this.rstripEl = q<HTMLCanvasElement>('.rstrip');
    const viewBtn = q<HTMLButtonElement>('.view');
    const zin = q<HTMLButtonElement>('.zoom-in');
    const zout = q<HTMLButtonElement>('.zoom-out');
    this.rstrip = new RecordStrip(this.rstripEl, {
      onGrab: () => this.platter.handOn(),
      onScrub: (rate) => this.platter.handRate(rate),
      onRelease: () => this.platter.handOff(),
      onSeek: (f) => {
        if (this.deck && !this.printing) this.deck.seek(f);
      },
      onLoop: (inF, outF) => {
        if (this.loopOn >= 0) {
          this.loops[this.loopOn] = { in: inF, out: outF };
          this.saveLoops();
          this.latch({ in: inF, out: outF }, this.slotBtns[this.loopOn] ?? null);
        } else this.latch({ in: inF, out: outF }, this.loutBtn);
        this.paintLoops();
      },
    });
    const paintView = (): void => {
      this.tableEl.classList.toggle('strip', this.stripShowing);
      this.rstripEl.hidden = !this.stripShowing;
      viewBtn.classList.toggle('on', this.stripView);
      viewBtn.textContent = this.stripView ? 'disc' : 'strip';
      zin.hidden = !this.stripView;
      zout.hidden = !this.stripView;
    };
    try {
      this.stripView = localStorage.getItem(`${VIEW_KEY}.${id}`) === 'strip';
    } catch {
      /* fine */
    }
    viewBtn.addEventListener('click', () => {
      this.stripView = !this.stripView;
      try {
        localStorage.setItem(`${VIEW_KEY}.${id}`, this.stripView ? 'strip' : 'disc');
      } catch {
        /* fine */
      }
      paintView();
    });
    zin.addEventListener('click', () => this.rstrip.zoomBy(0.5));
    zout.addEventListener('click', () => this.rstrip.zoomBy(2));
    paintView();

    // The phone's two zones: a hard, mostly-vertical swipe on anything
    // that is not an instrument snaps between the deck and the control
    // room; ▲ by the mini strip climbs back up.
    q<HTMLButtonElement>('.zup').addEventListener('click', () => this.setZone(0));
    {
      let z0: { x: number; y: number } | null = null;
      this.root.addEventListener('pointerdown', (e) => {
        if (!narrow.matches || arranging) return;
        const t = e.target as HTMLElement;
        if (t.closest('button, input, select, textarea, canvas, [draggable="true"]')) return;
        z0 = { x: e.clientX, y: e.clientY };
        try {
          this.root.setPointerCapture(e.pointerId);
        } catch {
          /* fine — the swipe just has to stay on the card */
        }
      });
      this.root.addEventListener('pointermove', (e) => {
        if (!z0) return;
        const dx = e.clientX - z0.x;
        const dy = e.clientY - z0.y;
        if (Math.abs(dy) > 70 && Math.abs(dy) > 2 * Math.abs(dx)) {
          const goUp = dy < 0;
          z0 = null;
          this.setZone(goUp ? 1 : 0);
        }
      });
      const zdone = (): void => {
        z0 = null;
      };
      this.root.addEventListener('pointerup', zdone);
      this.root.addEventListener('pointercancel', zdone);
    }

    // Layouts: rows (a stack), modes (four keys, one context row), panel
    // (four boxes two by two), rack (platter left, controls right, on a
    // desk). Kept per browser per deck; chosen in the tune menu.
    const modesRow = q('.modes');
    const setMode = (m: string): void => {
      for (const k of ['chop', 'loop', 'speed', 'tune']) this.root.classList.toggle(`m-${k}`, k === m);
      for (const b of this.root.querySelectorAll<HTMLButtonElement>('.mkey')) b.classList.toggle('on', b.dataset['mode'] === m);
      if (this.root.dataset['layout'] === 'modes') {
        tuning.hidden = m !== 'tune';
        tuneBtn.classList.toggle('on', m === 'tune');
      }
    };
    const setLayout = (l: string): void => {
      this.root.dataset['layout'] = l;
      modesRow.hidden = l !== 'modes';
      for (const b of this.root.querySelectorAll<HTMLButtonElement>('.lay')) b.classList.toggle('on', b.dataset['layout'] === l);
      if (l === 'modes') setMode(this.root.classList.contains('m-tune') ? 'tune' : this.root.classList.contains('m-loop') ? 'loop' : this.root.classList.contains('m-speed') ? 'speed' : 'chop');
      try {
        localStorage.setItem(`${LAYOUT_KEY}.${id}`, l);
      } catch {
        /* fine */
      }
    };
    for (const b of Array.from(this.root.querySelectorAll<HTMLButtonElement>('.mkey'))) {
      b.addEventListener('click', () => setMode(b.dataset['mode'] ?? 'chop'));
    }
    for (const b of Array.from(this.root.querySelectorAll<HTMLButtonElement>('.lay'))) {
      b.addEventListener('click', () => setLayout(b.dataset['layout'] ?? 'rows'));
    }
    {
      let l = 'rows';
      try {
        l = localStorage.getItem(`${LAYOUT_KEY}.${id}`) ?? 'rows';
      } catch {
        /* fine */
      }
      if (!['rows', 'modes', 'panel', 'rack'].includes(l)) l = 'rows';
      setLayout(l);
    }

    // Loops: in and out at the head make one and it is on; a slot keeps it
    // on the record (four per record, per browser); a kept slot toggles its
    // loop; `forget` empties the lit slot. Points show on the record.
    this.linBtn = q<HTMLButtonElement>('.lin');
    this.loutBtn = q<HTMLButtonElement>('.lout');
    this.slotBtns = Array.from(this.root.querySelectorAll<HTMLButtonElement>('.lslot'));
    this.linBtn.addEventListener('click', () => {
      const d = this.deck;
      if (d) this.markIn(d.status().pos);
    });
    this.loutBtn.addEventListener('click', () => {
      const d = this.deck;
      if (d) this.markOut(d.status().pos);
    });
    // Context at the pointer (UX-004): the groove under it on the disc, the
    // frame under it on the strip — seek, loop in, loop out, right there.
    onContext(q<HTMLCanvasElement>('.disc'), ({ x, y }) => {
      const d = this.deck;
      const clip = d?.tape.clips[0]?.[0];
      if (!d || !clip || clip.stop <= clip.start) return null;
      const u = this.platter.grooveAt(x, y);
      return this.pointMenu(u === null ? null : Math.round(clip.start + u * (clip.stop - clip.start)));
    });
    onContext(this.rstripEl, ({ x }) => {
      if (!this.deck) return null;
      return this.pointMenu(this.rstrip.frameAtClient(x));
    });
    for (const b of this.slotBtns) {
      const slot = Number(b.dataset['slot']);
      b.addEventListener('click', () => {
        const kept = this.loops[slot];
        if (!kept) {
          // Keep the loop that is on — a held chop's, since in/out keep
          // themselves the moment they are made.
          if (!this.region) {
            errEl.textContent = 'make a loop first — in and out, or a held chop';
            return;
          }
          this.loops[slot] = { ...this.region };
          this.loopOn = slot;
          this.latch(this.region, b);
          this.saveLoops();
        } else if (this.loopOn === slot) {
          this.loopOn = -1;
          this.latch(null, null);
        } else {
          this.loopOn = slot;
          this.latch({ ...kept }, b);
        }
        this.paintLoops();
      });
    }
    // Cut: a new plate in the crate from what is on the deck — the lit loop
    // (a slot's or the custom one), or the whole record. A copy: the deck
    // keeps playing what it has, and the crate has the plate to put on any
    // deck later, its own loops kept under its own key.
    const cutBtn = q<HTMLButtonElement>('.lcut');
    cutBtn.addEventListener('click', () => {
      const d = this.deck;
      const clip = d?.tape.clips[0]?.[0];
      if (!d || !clip || this.printing || !this.onCut) return;
      const r = this.region ?? { in: clip.start, out: clip.stop };
      const what = this.region ? (this.loopOn >= 0 ? `loop ${String(this.loopOn + 1)}` : 'loop') : 'whole';
      cutBtn.disabled = true;
      // The tape travels with the cut: marks that fit inside the region,
      // re-based to its start.
      const marks: LoopMarks = this.loops.map((l) =>
        l && l.in >= r.in && l.out <= r.out ? { in: l.in - r.in, out: l.out - r.in } : null,
      );
      void this.onCut(d, { start: r.in, stop: r.out }, `${this.recordName} · ${what}`, this.origin, marks)
        .catch((err: unknown) => {
          errEl.textContent = err instanceof Error ? err.message : String(err);
        })
        .finally(() => {
          cutBtn.disabled = false;
        });
    });
    q<HTMLButtonElement>('.lforget').addEventListener('click', () => {
      if (this.loopOn < 0) {
        errEl.textContent = 'light a slot to forget it';
        return;
      }
      this.loops[this.loopOn] = null;
      this.loopOn = -1;
      this.latch(null, null);
      this.saveLoops();
      this.paintLoops();
    });
    this.paintLoops();

    // The slinky: how far a held loop is pulled out on the groove. A look,
    // never a sound; each deck's own, 0 by default, kept per browser.
    this.slinkyIn = q<HTMLInputElement>('.slinky-in');
    this.slinkyV = q<HTMLButtonElement>('.slinky-v');
    try {
      const v = Number(localStorage.getItem(`${SLINKY_KEY}.${id}`));
      if (Number.isFinite(v) && v > 0) this.platter.slinky = Math.min(1, v);
    } catch {
      /* fine */
    }
    this.slinkyIn.addEventListener('input', () => this.setSlinky(Number(this.slinkyIn.value) / 100));
    this.slinkyV.addEventListener('click', () => this.setSlinky(0));
    // The camera on the arm: still, or riding the platter, or between —
    // one physics, a viewpoint. And the arm's pivot, where a hand left it.
    this.cameraIn = q<HTMLInputElement>('.camera-in');
    this.cameraV = q<HTMLButtonElement>('.camera-v');
    try {
      const v = Number(localStorage.getItem(`${CAMERA_KEY}.${id}`));
      if (Number.isFinite(v) && v > 0) this.platter.camera = Math.min(1, v);
      const raw = localStorage.getItem(`${ARM_KEY}.${id}`);
      if (raw) {
        const p = JSON.parse(raw) as { a?: unknown; d?: unknown };
        if (typeof p.a === 'number' && typeof p.d === 'number' && Number.isFinite(p.a) && Number.isFinite(p.d)) this.platter.pivot = clampPivot({ a: p.a, d: p.d });
      }
    } catch {
      /* fine */
    }
    this.paintCamera();
    this.cameraIn.addEventListener('input', () => this.setCamera(Number(this.cameraIn.value) / 100));
    this.cameraV.addEventListener('click', () => this.setCamera(0));
    this.paintSlinky();

    const trimIn = q<HTMLInputElement>('.trim-in');
    const trimV = q<HTMLButtonElement>('.trim-v');
    const showTrim = (): void => {
      trimV.textContent = `${this.trim >= 0 ? '+' : '−'}${Math.abs(this.trim).toFixed(1)}%`;
      trimV.classList.toggle('on', this.trim !== 0);
    };
    trimIn.addEventListener('input', () => {
      this.trim = Number(trimIn.value) / 10;
      showTrim();
      this.applySpeed();
    });
    trimV.addEventListener('click', () => {
      this.trim = 0;
      trimIn.value = '0';
      showTrim();
      this.applySpeed();
    });

    // Chop: press to loop the last ¼ … 16 beats of the record — the doubles
    // gesture on one deck, with the deck's own frame-accurate loop and its
    // 3 ms seam. Let go and the record runs on. With `hold` lit, the chop
    // LATCHES instead: it becomes the record's loop, the groove zooms to it,
    // and it stays until that chop is tapped again or hold is turned off.
    const holdBtn = q<HTMLButtonElement>('.hold');
    holdBtn.addEventListener('click', () => {
      this.hold = !this.hold;
      holdBtn.classList.toggle('on', this.hold);
      if (!this.hold && this.region) this.latch(null, null);
    });
    // The stylus: riding the groove, or on an arm with the record turning
    // under it — a switch to see what the other one is like.
    const stylusBtn = q<HTMLButtonElement>('.stylus');
    const paintStylus = (): void => {
      const arm = this.platter.stylus === 'arm';
      stylusBtn.textContent = arm ? 'arm' : 'stylus rides';
      stylusBtn.classList.toggle('on', arm);
      stylusBtn.title = arm ? 'the record turns under a fixed arm — tap to let the stylus ride' : 'the stylus rides the groove round the disc — tap for a fixed arm';
    };
    try {
      if (localStorage.getItem(STYLUS_KEY) === 'arm') this.platter.stylus = 'arm';
    } catch {
      /* fine */
    }
    stylusBtn.addEventListener('click', () => {
      this.platter.stylus = this.platter.stylus === 'arm' ? 'ride' : 'arm';
      try {
        localStorage.setItem(STYLUS_KEY, this.platter.stylus);
      } catch {
        /* fine */
      }
      paintStylus();
    });
    paintStylus();

    // The groove's hand: as a record is cut (counter-clockwise from the
    // outside in, so a fixed arm sees the platter turn clockwise) — the
    // default since 2026-09-05 — or the mirror the phosphor view began
    // with, kept as a switch.
    const handBtn = q<HTMLButtonElement>('.hand');
    const paintHand = (): void => {
      const cut = this.platter.hand === -1;
      handBtn.textContent = cut ? 'groove as cut' : 'groove mirrored';
      handBtn.classList.toggle('on', cut);
      handBtn.title = cut
        ? 'the groove winds in counter-clockwise, as a record is cut — tap for the mirror'
        : 'the groove winds in clockwise, a mirror of a real record — tap for as cut';
    };
    try {
      if (localStorage.getItem(HAND_KEY) === 'mirror') this.platter.hand = 1;
    } catch {
      /* fine */
    }
    handBtn.addEventListener('click', () => {
      this.platter.hand = this.platter.hand === -1 ? 1 : -1;
      try {
        localStorage.setItem(HAND_KEY, this.platter.hand === -1 ? 'cut' : 'mirror');
      } catch {
        /* fine */
      }
      paintHand();
    });
    paintHand();

    // Whose beat a chop is: the page's (so chops line up with the cassette's
    // grid whatever the platter does) or the record's own, editable.
    this.chopSrcBtn = q<HTMLButtonElement>('.chop-src');
    this.ownBpm = q<HTMLInputElement>('.own-bpm');
    this.chopSrcBtn.addEventListener('click', () => {
      this.chopSource = this.chopSource === 'page' ? 'own' : 'page';
      this.paintChopSource();
    });
    this.ownBpm.addEventListener('change', () => {
      this.bpm = clampBpm(Number(this.ownBpm.value));
      this.paintChopSource();
    });
    this.paintChopSource();
    for (const b of Array.from(this.root.querySelectorAll<HTMLButtonElement>('.chop'))) {
      const beats = Number(b.dataset['beats']);
      const lastBeats = (): { in: number; out: number } | null => {
        const d = this.deck;
        const clip = d?.tape.clips[0]?.[0];
        if (!d || !clip) return null;
        const s = d.status();
        const len = Math.round(this.chopFrames(beats, s.sampleRate));
        const out = Math.max(clip.start + Math.min(len, clip.stop - clip.start), Math.min(s.pos, clip.stop));
        return { in: Math.max(clip.start, out - len), out };
      };
      const hold = (e: PointerEvent): void => {
        e.preventDefault();
        if (!this.deck || this.printing) return;
        if (this.hold) {
          // Latch — or unlatch, if this chop is the one holding.
          if (this.latched === b) this.latch(null, null);
          else this.latch(lastBeats(), b);
          return;
        }
        if (this.chop) return;
        try {
          b.setPointerCapture(e.pointerId);
        } catch {
          /* a synthetic pointer has no capture; the release listeners still fire */
        }
        b.classList.add('held');
        const r = lastBeats();
        if (!r) return;
        this.chop = r;
        this.deck.setLoop(r.in, r.out, true);
      };
      const release = (): void => {
        if (!this.chop) return;
        b.classList.remove('held');
        this.chop = null;
        this.applyRecordLoop();
      };
      b.addEventListener('pointerdown', hold);
      b.addEventListener('pointerup', release);
      b.addEventListener('pointercancel', release);
      b.addEventListener('lostpointercapture', release);
    }
  }

  /** Make `r` the record's loop (null = the whole record), lit on `btn`. */
  /** Loop in at a frame of the record: the point waits for its out. */
  markIn(frame: number): void {
    const d = this.deck;
    const clip = d?.tape.clips[0]?.[0];
    if (!d || !clip || this.printing) return;
    this.pendingIn = Math.max(clip.start, Math.min(clip.stop, frame));
    this.paintLoops();
  }

  /** Loop out at a frame: the loop is made and kept in a slot. */
  markOut(frame: number): void {
    const d = this.deck;
    const clip = d?.tape.clips[0]?.[0];
    if (!d || !clip || this.printing) return;
    const at = Math.max(clip.start, Math.min(clip.stop, frame));
    const minLen = Math.round(d.tape.sampleRate * 0.05);
    // No in yet: the loop runs from the record's start to here.
    const inF = this.pendingIn ?? this.region?.in ?? clip.start;
    if (at < inF + minLen) {
      errEl.textContent = 'out must be after in';
      return;
    }
    this.pendingIn = null;
    // Tape on the record: the loop is kept the moment it is made — in the
    // first empty slot, else over the lit one, else the last — nothing
    // to save. (Owner, 2026-08-30.)
    let slot = this.loops.findIndex((l) => l === null);
    if (slot < 0) slot = this.loopOn >= 0 ? this.loopOn : 3;
    this.loops[slot] = { in: inF, out: at };
    this.loopOn = slot;
    this.latch({ in: inF, out: at }, this.slotBtns[slot] ?? this.loutBtn);
    this.saveLoops();
    this.paintLoops();
  }

  /** The context menu for a frame of the record (null: no point under the pointer). */
  private pointMenu(frame: number | null): MenuItem[] {
    const here = frame !== null;
    const q = (sel: string): HTMLButtonElement | null => this.root.querySelector<HTMLButtonElement>(sel);
    return [
      {
        kind: 'action',
        label: 'seek here',
        disabled: () => !here || this.printing,
        run: () => {
          if (frame !== null && this.deck && !this.printing) this.deck.seek(frame);
        },
      },
      { kind: 'action', label: 'loop in here', disabled: () => !here, run: () => frame !== null && this.markIn(frame) },
      { kind: 'action', label: 'loop out here', hint: 'makes the loop, kept in a slot', disabled: () => !here, run: () => frame !== null && this.markOut(frame) },
      { kind: 'sep' },
      { kind: 'action', label: 'cut the loop to a plate', disabled: () => q('.lcut')?.disabled ?? true, run: () => q('.lcut')?.click() },
      { kind: 'action', label: 'forget the lit loop', disabled: () => this.loopOn < 0, run: () => q('.lforget')?.click() },
      { kind: 'sep' },
      { kind: 'sub', label: 'settings', hint: 'the deck\'s rows', items: () => rowsMenu(this.root) },
    ];
  }

  private latch(r: { in: number; out: number } | null, btn: HTMLButtonElement | null): void {
    this.latched?.classList.remove('latched');
    this.latched = btn;
    if (!btn || !btn.classList.contains('lslot')) this.loopOn = -1;
    if (this.slotBtns.length > 0) this.paintLoops();
    btn?.classList.add('latched');
    this.region = r;
    this.applyRecordLoop();
  }

  /** A shelf item dropped on the card (set by the page). */
  onShelfDrop: ((key: string) => void) | null = null;
  /** Which zone the phone shows: 0 the deck, 1 the control room. */
  private zone: 0 | 1 = 0;

  /** The strip is on screen: chosen as the view, or as the control room's mini. */
  private get stripShowing(): boolean {
    return this.stripView || this.zone === 1;
  }

  setZone(z: 0 | 1): void {
    if (!narrow.matches) z = 0;
    if (z === this.zone) return;
    this.zone = z;
    this.root.dataset['zone'] = String(z);
    this.root.classList.toggle('zoomed-out', z === 1);
    if (z === 1) {
      // the hero collapses to the mini wheel + strip — the minimize
      this.tableEl.classList.add('strip');
      this.rstripEl.hidden = false;
    } else {
      this.tableEl.classList.toggle('strip', this.stripView);
      this.rstripEl.hidden = !this.stripView;
    }
  }

  /** One line for the tickler: the record and what the deck is doing. */
  get tickerText(): string {
    return `${this.recordName} · ${this.statusEl.textContent ?? ''}`;
  }

  /** What is on this deck, by key (`p:<sha>` once it is a plate). */
  get loadedKey(): string | null {
    return this.recordKey;
  }

  /** Take a new identity for what is on the deck (a plate key, once the
   *  page has plated it): the key swaps, tape under the old name moves. */
  adoptKey(key: string, name?: string): void {
    if (key === this.recordKey) return;
    const old = this.recordKey;
    this.recordKey = key;
    if (name) this.recordName = name;
    try {
      localStorage.setItem(`${RECORD_KEY}.${this.root.id}`, key);
    } catch {
      /* fine */
    }
    if (old && !hasMarks(key)) {
      const prior = loadMarks(old);
      if (prior) saveMarks(key, prior);
    }
    this.loadLoops();
  }

  /** The page turns whatever lands here into a crate plate; it returns the
   *  plate key so loops live under the content hash. */
  onLoaded: ((file: File, key: string | null) => Promise<string | null>) | null = null;

  /** The page broadcasts a loop edit to the link (debounced there). */
  onMarks: ((key: string, marks: LoopMarks) => void) | null = null;

  /** The link's word on this record's tape: apply, keeping what is lit if
   *  its slot survives — a lit loop follows the other hand's edit live. */
  applyMarks(marks: LoopMarks): void {
    const clip = this.deck?.tape.clips[0]?.[0];
    if (!clip) return;
    for (let i = 0; i < 4; i += 1) {
      const l = marks[i];
      this.loops[i] = l ? { in: clip.start + Math.max(0, l.in), out: clip.start + Math.min(clip.stop - clip.start, l.out) } : null;
    }
    if (this.loopOn >= 0) {
      const lit = this.loops[this.loopOn];
      if (lit) this.latch({ ...lit }, this.slotBtns[this.loopOn] ?? null);
      else {
        this.loopOn = -1;
        this.latch(null, null);
      }
    }
    this.paintLoops();
  }

  /** Cut a plate from this deck (set by the page): the region, a name, the record's cut speed. */
  onCut:
    | ((deck: DeckController, region: { start: number; stop: number }, name: string, origin: number, marks: LoopMarks) => Promise<void>)
    | null = null;
  /** The record's name, for a cut's. */
  private recordName = 'record';

  /** Read the record's waveform for the groove: one render, once per record. */
  private async refreshWave(): Promise<void> {
    const d = this.deck;
    const clip = d?.tape.clips[0]?.[0];
    if (!d || !clip || clip.stop <= clip.start) {
      this.platter.setWave(null);
      return;
    }
    try {
      const r = await d.exportWav(clip.start, clip.stop);
      const secs = (clip.stop - clip.start) / d.tape.sampleRate;
      const turns = Math.max(2, Math.min(16, Math.round(secs / 1.8)));
      const wave = await waveformOf(ctx, r.wav as ArrayBuffer, turns * 720);
      this.platter.setWave(wave);
      this.rstrip.setWave(wave);
    } catch {
      this.platter.setWave(null);
      this.rstrip.setWave(null);
    }
  }

  attach(deck: DeckController): void {
    this.deck = deck;
    const clip = deck.tape.clips[0]?.[0];
    if (clip) this.dropEl.textContent = `a record · ${fmtTime(clip.stop - clip.start, deck.tape.sampleRate)} · drop or tap to change`;
    this.statusEl.textContent = clip ? 'ready' : 'nothing on the deck yet';
    // The record's kept loops come back with it; which one was on does not.
    try {
      this.recordKey = clip ? localStorage.getItem(`${RECORD_KEY}.${this.root.id}`) : null;
    } catch {
      this.recordKey = null;
    }
    this.loadLoops();
    // A latched chop is a performance gesture, not state: a reload puts the
    // whole record back on, whatever loop the tape came back with.
    this.punched();
    void this.refreshWave();
  }

  /**
   * The beat bounce. A symmetric turn — from +v to −v at a constant rate over
   * N beats of real time — brings the record back to where the turn began,
   * N beats later; so if it begins on a beat, the beat is kept, backwards.
   * It reaches N·beat/4 of record past that point, so it begins on the last
   * beat from which that reach stays inside the bounds (mirrored going
   * back). Beats are the chop's (page or own), from the record's start.
   */
  /** How far past the end an aggro bounce runs, tape frames: up to half a beat. */
  private overshoot(sr: number): number {
    return this.aggro > 0 ? (this.aggro * this.chopFrames(1, sr)) / 2 : 0;
  }

  /**
   * The aggro bounce's whip back. At the flip the record was some phase
   * into a beat, going forward; coming back faster than it went (up to 2×,
   * the deck's ceiling) its phase runs backwards faster than the beat clock
   * runs forwards, so the two meet — and there the return drops to the
   * platter's own rate, on the beat, backwards. The meeting is predicted
   * from the deck's own speed and asked for a follower's lag early.
   */
  private catchBeat(s: DeckStatus, nowMs: number): void {
    const c = this.catching;
    if (!c) return;
    const t = nowMs / 1000;
    if (this.platter.state.held || t - c.tF > 4 * c.period) {
      this.catching = null;
      this.applySpeed();
      return;
    }
    const wrap = (x: number): number => ((x % 1) + 1) % 1;
    // Record phase (backwards) plus the clock's phase since the flip.
    const sum = wrap((s.pos - c.start) / c.beatF + (c.pF - c.start) / c.beatF + (t - c.tF) / c.period);
    const rate = Math.abs(s.speed); // the deck's, not the ask
    const closing = (rate * s.sampleRate) / c.beatF - 1 / c.period; // per second, downwards
    if (closing <= 0) return;
    const toMeet = sum / closing;
    if (toMeet <= 0.045 + 1 / 60) {
      this.catching = null;
      this.platter.turn(this.platter.state.omega, -c.v, 0.05);
      this.applySpeed();
    }
  }

  private beatBounce(s: DeckStatus, b: { in: number; out: number }, start: number, nowMs: number): void {
    const beatF = this.chopFrames(1, s.sampleRate);
    if (!(beatF > 0)) return;
    const reach = (this.turnBeats * beatF) / 4;
    const rate = Math.abs(s.speed);
    if (rate < 0.05) return;
    if (this.aggro > 0 && this.dir > 0 && s.speed > 0) {
      // Aggro: run past the end by the overshoot, then whip back — at once,
      // faster than it went — and catch the beat on the way (catchBeat).
      const over = this.overshoot(s.sampleRate);
      const leadF = 0.045 * rate * s.sampleRate;
      if (s.pos < b.out + over - leadF) return;
      const v = Math.abs(this.platter.state.omega) || this.nominalRate();
      const k = Math.min(SPEED_MAX / v, 1 + this.aggro);
      this.dir = -1;
      this.platter.turn(v, -k * v, 0);
      this.catching = {
        pF: s.pos,
        tF: nowMs / 1000,
        v,
        beatF,
        period: beatF / (this.nominalRate() * s.sampleRate),
        start,
      };
      // The motor holds the whip's speed until the beat is caught; then
      // applySpeed() gives it the platter's own rate back.
      this.platter.setTarget(-k * v);
      return;
    }
    // Headroom: the turn's far point must stay a hair inside the bounds
    // either way, or the deck clamps at the tape's end and brakes (and a
    // brake is not a turn). At the record's start that means the first
    // beat with room — the record's first beat is skipped if the turn does
    // not fit before it, just as the last partial beat is at the end.
    const margin = beatF * 0.03;
    // The platform's deck follows a speed with a ~130 ms lag (T-034 pending
    // upstream), which lands the turn late by about that much; the beat is
    // asked for that much early so the tape turns on it. Measured: 110 ms
    // for a ramp, 45 ms for a step. Goes when T-034 lands.
    const lead = (this.turnBeats > 0 ? 0.11 : 0.045) * rate * s.sampleRate;
    let p0: number | null = null;
    if (this.dir > 0 && s.speed > 0) {
      const n = Math.floor((b.out - reach - margin - start) / beatF);
      const at = start + n * beatF;
      if (at > b.in && s.pos >= at - lead) p0 = at - lead;
    } else if (this.dir < 0 && s.speed < 0) {
      const n = Math.ceil((b.in + reach + margin - start) / beatF);
      const at = start + n * beatF;
      if (at < b.out && s.pos <= at + lead) p0 = at + lead;
    }
    if (p0 === null) return;
    // Late by however far the head got past the point since the last frame.
    const late = Math.abs(s.pos - p0) / (rate * s.sampleRate);
    const period = beatF / (this.nominalRate() * s.sampleRate); // real seconds per beat
    const from = this.platter.state.omega;
    this.dir = -this.dir;
    this.platter.turn(from, -from, this.turnBeats * period, late);
    this.applySpeed();
  }

  private applySpeed(): void {
    this.platter.setTarget((this.dir * (this.rpm / this.origin)) * (1 + this.trim / 100));
  }

  /** The record's cut speed; lit on its button. A new record resets to 45. */
  private setOrigin(rpm: number): void {
    this.origin = rpm;
    for (const o of this.originBtns) o.classList.toggle('on', Number(o.dataset['origin']) === rpm);
  }

  /** The stretch the record cycles over: the punched loop, else the whole clip. */
  private bounds(): { in: number; out: number } | null {
    const clip = this.deck?.tape.clips[0]?.[0];
    if (!clip) return null;
    return this.region ?? { in: clip.start, out: clip.stop };
  }

  private saveLoops(): void {
    const clip = this.deck?.tape.clips[0]?.[0];
    if (!this.recordKey || !clip) return;
    const marks = this.loops.map((l) => (l ? { in: l.in - clip.start, out: l.out - clip.start } : null));
    saveMarks(this.recordKey, marks);
    this.onMarks?.(this.recordKey, marks);
  }

  private loadLoops(): void {
    this.loops = [null, null, null, null];
    this.loopOn = -1;
    this.pendingIn = null;
    const clip = this.deck?.tape.clips[0]?.[0];
    const raw = this.recordKey && clip ? loadMarks(this.recordKey) : null;
    if (raw && clip) {
      for (let i = 0; i < 4; i += 1) {
        const l = raw[i];
        if (l) this.loops[i] = { in: clip.start + Math.max(0, l.in), out: clip.start + Math.min(clip.stop - clip.start, l.out) };
      }
    }
    this.paintLoops();
  }

  private paintLoops(): void {
    this.linBtn.classList.toggle('on', this.pendingIn !== null);
    this.loutBtn.classList.toggle('on', this.latched === this.loutBtn);
    this.slotBtns.forEach((b, i) => {
      const kept = this.loops[i];
      b.classList.toggle('kept', kept !== null);
      b.classList.toggle('on', this.loopOn === i);
      b.title = kept
        ? this.loopOn === i
          ? 'this loop is on — tap to let the record run'
          : 'a kept loop — tap to put it on'
        : 'empty — tap to keep the loop that is on here';
    });
  }

  /** The points on the record, for the platter. */
  private marks(frac: (f: number) => number): GrooveMark[] {
    const out: GrooveMark[] = [];
    this.loops.forEach((l, i) => {
      if (!l) return;
      out.push({ at: frac(l.in), kind: 'in', slot: i, on: this.loopOn === i });
      out.push({ at: frac(l.out), kind: 'out', slot: i, on: this.loopOn === i });
    });
    if (this.pendingIn !== null) out.push({ at: frac(this.pendingIn), kind: 'in', slot: -1, on: true });
    return out;
  }

  setSlinky(v: number): void {
    this.platter.slinky = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    try {
      localStorage.setItem(`${SLINKY_KEY}.${this.root.id}`, String(this.platter.slinky));
    } catch {
      /* fine */
    }
    this.paintSlinky();
  }

  private paintSlinky(): void {
    const x = this.platter.slinky;
    this.slinkyIn.value = String(Math.round(x * 100));
    this.slinkyV.textContent = x.toFixed(2);
    this.slinkyV.classList.toggle('on', x > 0);
  }

  setCamera(v: number): void {
    this.platter.camera = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    try {
      localStorage.setItem(`${CAMERA_KEY}.${this.root.id}`, String(this.platter.camera));
    } catch {
      /* fine */
    }
    this.paintCamera();
  }

  private paintCamera(): void {
    const x = this.platter.camera;
    this.cameraIn.value = String(Math.round(x * 100));
    this.cameraV.textContent = x.toFixed(2);
    this.cameraV.classList.toggle('on', x > 0);
  }

  /** The platter's nominal rate against the record's own speed, unsigned. */
  private nominalRate(): number {
    return (this.rpm / this.origin) * (1 + this.trim / 100);
  }

  /** Tape frames in `beats`: a page beat is real time, so it covers more
   *  tape the faster the platter turns; a record beat is the record's own. */
  private chopFrames(beats: number, sr: number): number {
    if (this.chopSource === 'own') return (beats * 60 * sr) / this.bpm;
    return ((beats * 60 * sr) / tempo.get().bpm) * this.nominalRate();
  }

  private paintChopSource(): void {
    const own = this.chopSource === 'own';
    this.chopSrcBtn.textContent = own ? 'own bpm' : 'page bpm';
    this.chopSrcBtn.classList.toggle('on', own);
    this.chopSrcBtn.title = own
      ? "chops count the record's own beats — tap for the page's tempo"
      : "chops count the page's beats, whatever the platter does — tap for the record's own";
    this.ownBpm.hidden = !own;
    this.ownBpm.value = String(this.bpm);
  }

  /** The record's own loop: its bounds, on in loop mode, off in bounce. */
  private applyRecordLoop(): void {
    const d = this.deck;
    if (!d) return;
    const b = this.bounds();
    if (b && this.mode === 'loop') d.setLoop(b.in, b.out, true);
    else d.setLoop(b?.in ?? 0, b?.out ?? 0, false);
  }

  private punched(): void {
    this.applyRecordLoop();
  }

  /** Put a file on the deck as its record (the print path), with its tempo and cut speed. */
  async put(file: File, bpm = 90, origin = 45, key?: string): Promise<PutResult> {
    const r = await this.load(file, key);
    this.bpm = bpm;
    this.paintChopSource();
    this.setOrigin(origin);
    return r;
  }

  /** Resolve true once the deck can take a record (booted, not mid-print). */
  async ready(timeoutMs = 20000): Promise<boolean> {
    const t0 = Date.now();
    while (!this.deck || this.printing) {
      if (Date.now() - t0 >= timeoutMs) return false;
      await new Promise((r) => setTimeout(r, 250));
    }
    return true;
  }

  private async load(file: File, key?: string): Promise<PutResult> {
    // Declines are RETURNED, never swallowed: every caller can say so.
    if (!this.deck) return 'no-deck';
    if (this.printing) return 'mid-print';
    this.recordKey = key ?? `file:${file.name}:${String(file.size)}`;
    this.recordName = file.name.replace(/\.wav$/i, '');
    try {
      localStorage.setItem(`${RECORD_KEY}.${this.root.id}`, this.recordKey);
    } catch {
      /* fine */
    }
    resume();
    this.printing = true;
    this.platter.motor(false);
    this.motorBtn.classList.remove('on');
    errEl.textContent = '';
    this.dropEl.classList.add('busy');
    this.latch(null, null);
    this.setOrigin(45);
    let result: PutResult = 'printed';
    try {
      await printFile(ctx, this.deck, file, (f) => {
        this.dropEl.textContent = `printing ${file.name} … ${String(Math.round(f * 100))}%`;
      });
      this.dropEl.textContent = `${file.name.replace(/\.wav$/i, '')} · drop or tap to change`;
      this.statusEl.textContent = 'ready';
    } catch (err) {
      result = 'failed';
      errEl.textContent = err instanceof Error ? err.message : String(err);
      this.dropEl.textContent = 'no record — drop a WAV, or tap to pick one';
    } finally {
      this.dropEl.classList.remove('busy');
      this.printing = false;
      // Whatever landed here becomes a crate plate: the record's identity is
      // its content hash from now on, so its tape can travel by hash.
      if (this.onLoaded) {
        void this.onLoaded(file, this.recordKey).then((key) => {
          if (key) this.adoptKey(key);
        });
      }
      this.loadLoops();
      this.punched();
      this.applySpeed();
      void this.refreshWave();
    }
    return result;
  }

  /** A declined put, said out loud (frame() leaves statusEl alone while no deck runs). */
  private saidNo(r: PutResult): void {
    if (r === 'no-deck') this.statusEl.textContent = 'the deck is still waking — drop it again in a moment';
    // 'mid-print' already shows as printing …% on the drop line; 'failed' painted errEl.
  }

  frame(nowMs: number): void {
    const d = this.deck;
    if (!d) return;
    d.tick();
    this.platter.enabled = !this.printing;
    const s = d.status();
    // The groove: the record's clip laid out as a spiral, one turn per 1.8 s
    // at 33⅓, the head where the tape is.
    const clip = d.tape.clips[0]?.[0];
    const b = this.bounds();
    // The deck parks itself at the tape's ends (clamp, brake, STOPPED), and
    // a speed it was already sent does not wake it. If the platter is
    // turning and the tape can honour it from here, roll again.
    if (!this.printing && s.state === XPORT.STOPPED) {
      const w = this.platter.state.omega;
      const canRoll = (w > 0.02 && s.pos < s.lengthFrames) || (w < -0.02 && s.pos > 0);
      if (canRoll) {
        d.play();
        d.speed(Math.max(-SPEED_MAX, Math.min(SPEED_MAX, w)));
      }
    }
    if (this.catching) this.catchBeat(s, nowMs);
    if (b && (this.mode === 'bounce' || this.mode === 'beat') && !this.printing && !this.chop) {
      if (this.mode === 'beat' && clip && !this.platter.turning && !this.catching) this.beatBounce(s, b, clip.start, nowMs);
      // Off the end going forward, or off the start going back: turn the
      // motor round. The platter does the rest — decelerates through zero,
      // pitch falling away and returning — and the head comes back. (In beat
      // bounce this is the backstop, for a region too short for a turn; an
      // aggro bounce is allowed its run past the end.)
      const over = this.mode === 'beat' ? this.overshoot(s.sampleRate) : 0;
      const was = this.dir;
      if (this.dir > 0 && s.pos >= b.out + over && s.speed > 0) this.dir = -1;
      else if (this.dir < 0 && s.pos <= b.in && s.speed < 0) this.dir = 1;
      // The whip holds its own target until the beat is caught.
      if (this.dir !== was || !this.catching) this.applySpeed();
    }
    if (clip && clip.stop > clip.start) {
      const len = clip.stop - clip.start;
      const frac = (f: number): number => (f - clip.start) / len;
      this.platter.setGroove({
        progress: frac(s.pos),
        turns: Math.max(2, Math.min(16, Math.round(len / s.sampleRate / 1.8))),
        loop: this.chop ? { in: frac(this.chop.in), out: frac(this.chop.out) } : null,
        region: this.region ? { in: frac(this.region.in), out: frac(this.region.out) } : null,
        bars: this.region
          ? (this.region.out - this.region.in) / (this.chopFrames(1, s.sampleRate) * (this.chopSource === 'page' ? tempo.get().meter.beats : 4))
          : null,
        level: s.outPeak,
        marks: this.marks(frac),
      });
      if (this.stripShowing) {
        const toFrames = (m: GrooveMark): StripMark => ({ ...m, at: clip.start + m.at * len });
        this.rstrip.frame(
          {
            pos: s.pos,
            sr: s.sampleRate,
            clip: { start: clip.start, stop: clip.stop },
            lit: this.region,
            marks: this.marks(frac).map(toFrames),
            beatF: this.chopFrames(1, s.sampleRate),
          },
          nowMs,
        );
      }
    } else {
      this.platter.setGroove(null);
    }
    this.platter.tick(nowMs);
    this.counterEl.textContent = fmtTime(s.pos, s.sampleRate);
    const rolling = s.state === XPORT.ROLLING || s.state === XPORT.SPINUP;
    const bar = this.meterEl.firstElementChild as HTMLElement | null;
    if (bar) bar.style.width = `${String(Math.min(100, s.outPeak * 100))}%`;
    this.meterEl.classList.toggle('hot', s.outPeak > 0.98);
    if (!this.printing) {
      this.statusEl.textContent = s.dead
        ? 'the audio engine died — reload'
        : rolling
          ? `${s.speed < 0 ? '◀ ' : ''}${Math.abs(s.speed).toFixed(2)}× ${(12 * Math.log2(Math.max(0.01, Math.abs(s.speed)))).toFixed(1)} st${this.chop ? ' · chop' : ''}${this.platter.held ? ' · hand' : ''}`
          : s.underruns > 0
            ? `stopped · ${String(s.underruns)} underruns`
            : 'stopped';
    }
  }
}

const tempo = new TempoStore();
const uiA = new DeckUI('deck-a');
const uiB = new DeckUI('deck-b');
// ------------------------------------------------------------------ the crate and the link
//
// One spool per session; the link is the key. Plates go up as they are
// cut: preview first, the plate behind it. Whoever holds the link sees
// them fill in on their own crate. Nothing here blocks the instrument — a
// failed upload is a label on the plate, never a stall.

let session: Session | null = null;
const crate = new Crate();
const pipeline = new SharePipeline(ctx, () => session, () => {
  void crate.refresh();
  renderLink();
  renderFeed();
  rebuildStape();
});
const incoming = new Incoming(
  ctx,
  (sha) => crate.has(sha),
  () => {
    crate.setGhosts(incoming.list());
    if (incoming.list().some((r) => r.state === 'full' && r.plate)) void crate.refresh();
    renderFeed();
  },
);

function shareLabel(sha: string): string {
  const st = pipeline.stateOf(sha);
  switch (st.s) {
    case 'local':
      return '';
    case 'rendering':
      return 'rendering…';
    case 'uploading':
      return `sending ${st.what}${st.attempt > 1 ? ` (try ${String(st.attempt)})` : ''}…`;
    case 'preview':
      return 'preview on the link · plate sending…';
    case 'shared':
      return 'on the link';
    case 'failed':
      return `not shared — ${st.why}`;
  }
}

/** A mark on a tape becomes a plate: cut, shelved, and sent to the link. */
/** A cut from a deck: the record is on track 1, at the record's own speed. */
/** Share a plate ON THIS LINK: the intent is remembered per spool, so only
 *  what was cut or dropped here queues, retries, and shows as pending —
 *  never the whole crate's history on a fresh link. */
function sharePlate(plate: Plate): void {
  const code = session?.spool.code;
  if (code) markIntent(code, plate.sha256);
  pipeline.share(plate);
}

async function cutDeck(deck: DeckController, region: { start: number; stop: number }, name: string, origin: number, marks: LoopMarks): Promise<void> {
  const device = session?.device ?? 'here';
  const plate: Plate = await cutPlate(deck, region, `${name} · ${session?.who ?? 'here'}`, device, origin, 0b0001);
  if (marks.some((m) => m !== null)) saveMarks(`p:${plate.sha256}`, marks);
  await crate.refresh();
  cratePicker.choose(`p:${plate.sha256}`);
  sharePlate(plate);
}
uiA.onCut = cutDeck;
uiB.onCut = cutDeck;

async function cutMark(g: TakeGroup, name: string, deck: DeckController, trackMask: number): Promise<void> {
  const device = session?.device ?? 'here';
  const plate: Plate = await cutPlate(deck, g, `${name} · ${session?.who ?? 'here'}`, device, 45, trackMask);
  await crate.refresh();
  sharePlate(plate);
}

const cassette = new Cassette(el('cassette'), {
  resume,
  fmtTime,
  error: (m) => {
    errEl.textContent = m;
  },
  cut: cutMark,
}, tempo);

// The cassette strip's context (UX-004): the frame under the pointer.
{
  const cassEl = el('cassette');
  const strip = cassEl.querySelector<HTMLCanvasElement>('.cstrip');
  if (strip) {
    onContext(strip, ({ x }) => {
      const f = cassette.frameAtClient(x);
      if (f === null) return null;
      const btn = (sel: string): HTMLButtonElement | null => cassEl.querySelector<HTMLButtonElement>(sel);
      return [
        { kind: 'action', label: 'seek here', run: () => cassette.seekTo(f) },
        { kind: 'action', label: 'loop in here', run: () => cassette.markInAt(f) },
        { kind: 'action', label: 'loop out here', hint: 'engages the loop', run: () => cassette.markOutAt(f) },
        { kind: 'action', label: 'bar 1 here', hint: 'the tempo grid starts at this frame', run: () => tempo.set({ origin: f }) },
        { kind: 'sep' },
        { kind: 'action', label: 'cut the loop to a plate', run: () => btn('.cut-loop')?.click() },
        { kind: 'sep' },
        { kind: 'sub', label: 'settings', hint: 'the cassette\'s rows', items: () => rowsMenu(cassEl) },
      ];
    });
  }
}

// The metronome: the page's beat, seen and heard — with the tape while the
// cassette plays, on its own while it stands. Its tick goes to the speakers
// alone; the cassette hears the mix and the inputs, never this.
const metronome = new MetronomePane(el('metronome'), ctx, {
  resume,
  tape: () => {
    const d = cassette.deck;
    if (!d) return null;
    const s = d.status();
    return { pos: s.pos, speed: s.speed, sampleRate: s.sampleRate };
  },
}, tempo);

// The listener hears what the cassette hears: the mix and the inputs, on
// its own bus, with an analyser for its strip.
const listenBus = ctx.createGain();
// The listener hears the record head: the floor comes through in 1's `record`.
sources.bus.connect(listenBus);
const analyser = ctx.createAnalyser();
analyser.fftSize = 2048;
listenBus.connect(analyser);
const listener = new Listener(el('listener'), ctx, analyser, {
  resume,
  fmtTime,
  error: (m) => {
    errEl.textContent = m;
  },
  cut: cutMark,
});
// The listener rolls from the first touch — the gesture that starts audio.
document.addEventListener('pointerdown', () => listener.roll(), { passive: true });

const linkStatus = el('link-status');

// ---------------------------------------------------------------- session card
//
// The link's back-and-forth in one place: shout-outs and shared audio,
// oldest first, everything playable in line. Hold to talk and the mic
// becomes a plate — cut to the crate, sent on the link — so a conversation
// is listen, talk, let go; the other side hears it, answers, and their
// answer lands here the same way.
const feedEl = el('feed');
const feedCount = el('feed-count');
let feedPlaying: { src: AudioBufferSourceNode; id: string } | null = null;

function stopFeedAudio(): void {
  feedPlaying?.src.stop();
  feedPlaying = null;
}

async function feedAudioOf(entryId: string, sha: string | null): Promise<AudioBuffer | null> {
  if (sha) {
    const b = await plateAudio(sha);
    if (b) return ctx.decodeAudioData(await b.arrayBuffer());
  }
  const row = incoming.list().find((r) => r.entry.id === entryId);
  return row?.previewBuffer ?? null;
}

/** My plates still on their way to the link (or stuck): they show at the
 *  end of the feed and the timeline at once — your own cut never vanishes
 *  into an upload queue. Once the take winds, the entry takes over. */
function pendingPlates(): Plate[] {
  const s = session;
  if (!s) return [];
  const wanted = intents(s.spool.code);
  return crate.all
    .filter((pl) => pl.source === 'mine' && wanted.includes(pl.sha256) && !s.takeOf(pl.sha256))
    .sort((a, b) => a.createdAt - b.createdAt);
}

/** One line per chat row: the content rides a track inside a masked
 *  window; when it overflows, a second copy joins and the track loops
 *  like a ticker (owner, 2026-08-31). */
function feedLine(li: HTMLElement, ...parts: (Node | string)[]): void {
  const wrap = document.createElement('span');
  wrap.className = 'ftext';
  const track = document.createElement('span');
  track.className = 'ftrack';
  const inner = document.createElement('span');
  inner.className = 'fscroll';
  inner.append(...parts);
  track.appendChild(inner);
  wrap.appendChild(track);
  li.appendChild(wrap);
}

// The marquee is frame-driven so a finger can grab it: hold a looping
// row and the tape follows your drag; let go and the crawl resumes.
let feedLoops: { key: string; track: HTMLElement; w: number; off: number }[] = [];
let feedGrab: { key: string; x: number; moved: number } | null = null;
let feedMoved = 0;
let feedLoopMs = 0;
/** Which chat row is awake (its trash showing); survives re-renders. */
let activeRowId: string | null = null;

function loopOverflowing(root: HTMLElement): void {
  const prev = new Map(feedLoops.map((l) => [l.key, l.off]));
  feedLoops = [];
  for (const wrap of Array.from(root.querySelectorAll<HTMLElement>('.ftext'))) {
    const track = wrap.querySelector<HTMLElement>('.ftrack');
    const inner = track?.querySelector<HTMLElement>('.fscroll');
    if (!track || !inner || wrap.clientWidth === 0) continue;
    if (inner.scrollWidth > wrap.clientWidth + 2) {
      const w = inner.scrollWidth + 28;
      const copy = inner.cloneNode(true) as HTMLElement;
      copy.setAttribute('aria-hidden', 'true');
      track.appendChild(copy);
      wrap.classList.add('loop');
      const key = wrap.closest('li')?.getAttribute('data-fid') ?? '';
      feedLoops.push({ key, track, w, off: prev.get(key) ?? 0 });
    }
  }
}

function feedLoopsFrame(nowMs: number): void {
  const dtRaw = feedLoopMs === 0 ? 1 / 60 : (nowMs - feedLoopMs) / 1000;
  const dt = Number.isFinite(dtRaw) ? Math.min(0.25, Math.max(0, dtRaw)) : 1 / 60;
  feedLoopMs = nowMs;
  for (const l of feedLoops) {
    if (feedGrab?.key !== l.key) l.off += 36 * dt;
    l.off = ((l.off % l.w) + l.w) % l.w;
    l.track.style.transform = `translateX(${String(-l.off)}px)`;
  }
}

feedEl.addEventListener('pointerdown', (e) => {
  const t = e.target as HTMLElement;
  const wrap = t.closest('.ftext.loop');
  const li = t.closest('li');
  const key = li instanceof HTMLElement ? (li.getAttribute('data-fid') ?? '') : '';
  if (!(wrap instanceof HTMLElement) || !key) return;
  feedGrab = { key, x: e.clientX, moved: 0 };
  try {
    wrap.setPointerCapture(e.pointerId);
  } catch {
    /* synthetic */
  }
});
feedEl.addEventListener('pointermove', (e) => {
  const gr = feedGrab;
  if (!gr) return;
  const l = feedLoops.find((x) => x.key === gr.key);
  const dx = e.clientX - gr.x;
  gr.x = e.clientX;
  gr.moved += Math.abs(dx);
  if (l) l.off -= dx;
});
const feedGrabEnd = (): void => {
  feedMoved = feedGrab?.moved ?? 0;
  feedGrab = null;
};
feedEl.addEventListener('pointerup', feedGrabEnd);
feedEl.addEventListener('pointercancel', feedGrabEnd);
feedEl.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const tun = t.closest('.tunnel');
  if (tun instanceof HTMLElement) {
    if (tun.getAttribute('data-sealed')) {
      tickerHelp('that door is locked — the key comes from a person');
      return;
    }
    const link = tun.getAttribute('data-link');
    if (link) {
      tickerHelp('through the tunnel…', '#cdbcd9');
      location.href = link;
      location.reload();
    }
    return;
  }
  if (t.closest('button')) return;
  if (feedMoved > 8) {
    feedMoved = 0;
    return;
  }
  const li = t.closest('#feed li');
  if (!(li instanceof HTMLElement)) return;
  const key = li.getAttribute('data-fid');
  activeRowId = activeRowId === key ? null : key;
  for (const row of feedEl.querySelectorAll('li')) row.classList.toggle('active', activeRowId !== null && row.getAttribute('data-fid') === activeRowId);
});
// A tap anywhere else puts the woken row back to sleep.
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest?.('#feed li')) return;
  if (activeRowId === null) return;
  activeRowId = null;
  for (const row of feedEl.querySelectorAll('li.active')) row.classList.remove('active');
});

function renderFeed(): void {
  if (!session) return;
  const items = session.feed().slice(-40);
  const pending = pendingPlates();
  feedEl.textContent = '';
  const n = items.length + pending.length;
  feedCount.textContent = n ? `${String(n)} on the link` : 'nobody has said anything yet';
  for (const e of items) {
    const li = document.createElement('li');
    li.setAttribute('data-fid', e.id);
    if (activeRowId === e.id) li.classList.add('active');
    const d = e.data as { device?: string; who?: string; name?: string; sha256?: string } | undefined;
    const who = document.createElement('b');
    who.textContent = `${d?.who ?? d?.device ?? '?'}`;
    who.style.color = colorOf(d?.device ?? '?');
    li.appendChild(who);
    const dd = e.data as { voice?: boolean; frames?: number; rate?: number } | undefined;
    const gone = Session.goneOf(e);
    if (e.kind === 'note' || e.kind === 'spool' || e.kind === 'item') {
      const body = document.createElement('span');
      if (gone) body.className = 'faint';
      // A forgotten message is GONE: three dots stand where it was.
      body.textContent = gone ? '…' : e.body;
      if (gone) {
        const g = document.createElement('span');
        g.className = 'faint';
        g.textContent = ` · forgotten by ${gone.who ?? gone.device ?? '?'}`;
        feedLine(li, body, g);
      } else if (e.kind === 'item' && presetOf(e)) {
        // A rack offered to the room (UX-006f): apply it here — or, in a
        // shared room, make it the room's — and keep it in your satchel.
        const pre = presetOf(e);
        if (pre) {
          feedLine(li, `🗄 ${pre.name}`);
          const mkChip = (label: string, fn: () => void): void => {
            const b = document.createElement('button');
            b.className = 'chip keytake';
            b.textContent = label;
            b.addEventListener('click', fn);
            li.appendChild(b);
          };
          mkChip(roomPolicy === 'shared' ? "make it the room's rack" : 'apply', () => {
            const s3 = session;
            if (roomPolicy === 'shared' && s3) {
              lastRackSeen = s3.windRack(pre.rack).id;
              applyRoom();
            } else takeRack(pre.rack);
          });
          if (satchelPresets().some((p) => sameRack(p.rack, pre.rack))) {
            const got = document.createElement('span');
            got.className = 'faint';
            got.textContent = ' in your satchel';
            li.appendChild(got);
          } else {
            mkChip('keep', () => {
              void keepPreset(pre.name, pre.rack).then(() => renderFeed());
            });
          }
        }
      } else if (e.kind === 'item') {
        feedLine(li, `🗝 ${e.body || 'something'}`);
        const di = e.data as { link?: string } | undefined;
        const lk3 = di?.link ? parseSpoolLink(di.link) : null;
        const held = lk3 ? spoolRows.some((r) => r.code === lk3.code && r.link && linkHasKey(r.link)) : false;
        if (lk3 && !held) {
          const take = document.createElement('button');
          take.className = 'chip keytake';
          take.textContent = 'take';
          take.addEventListener('click', () => {
            takeItem(e);
          });
          li.appendChild(take);
        } else if (lk3 && held) {
          const got = document.createElement('span');
          got.className = 'faint';
          got.textContent = ' on your ring';
          li.appendChild(got);
        }
      } else if (e.kind === 'spool') {
        const dd2 = e.data as { link?: string } | undefined;
        const parts: (Node | string)[] = e.body ? [`${e.body} `] : [];
        const lk2 = dd2?.link ? parseSpoolLink(dd2.link) : null;
        if (lk2) parts.push(tunnelChip(lk2));
        feedLine(li, ...parts);
      } else {
        feedLine(li, ...noteBodyParts(e.body));
      }
      if (!gone && d?.device === session.device) {
        const trash = document.createElement('button');
        trash.className = 'chip trash';
        trash.textContent = '🗑';
        trash.setAttribute('aria-label', 'trash this');
        trash.addEventListener('click', () => {
          session?.windGone(e);
          renderFeed();
        });
        li.appendChild(trash);
      }
    } else {
      const name = document.createElement('span');
      name.className = 'faint';
      name.textContent = gone
        ? '…'
        : dd?.voice === true
          ? `voice · ${dd.frames && dd.rate ? fmtTime(dd.frames, dd.rate) : 'a memo'}`
          : (d?.name ?? 'a take');
      li.appendChild(name);
      li.removeChild(name);
      if (gone) {
        const g = document.createElement('span');
        g.className = 'faint';
        g.textContent = ` · forgotten by ${gone.who ?? gone.device ?? '?'}`;
        feedLine(li, name, g);
      } else {
        feedLine(li, name);
      }
      const onTape = stape.clips.find((cl) => cl.id === e.id) ?? null;
      const soloed = onTape !== null && stape.soloId === e.id && stape.dir !== 0;
      if (soloed) li.classList.add('playing');
      const chip = document.createElement('button');
      chip.className = 'chip';
      chip.hidden = gone !== null;
      chip.textContent = soloed || feedPlaying?.id === e.id ? 'stop' : 'play';
      chip.addEventListener('click', () => {
        resume();
        if (onTape) {
          // The chat's play is the timeline playing: this clip alone, at
          // its spot, the transport showing it.
          if (soloed) stape.stop();
          else stape.playClip(e.id);
          renderFeed();
          return;
        }
        if (feedPlaying?.id === e.id) {
          stopFeedAudio();
          renderFeed();
          return;
        }
        stopFeedAudio();
        void feedAudioOf(e.id, d?.sha256 ?? null).then((buf) => {
          if (!buf) {
            chip.textContent = 'on its way…';
            return;
          }
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.onended = () => {
            if (feedPlaying?.src === src) feedPlaying = null;
            renderFeed();
          };
          src.start();
          feedPlaying = { src, id: e.id };
          renderFeed();
        });
      });
      li.appendChild(chip);
      // Yours to take back: winds the forget (struck everywhere) and drops
      // the local plate — unless a deck is playing it, then the audio stays.
      if (!gone && d?.device === session.device && d.sha256) {
        const sha = d.sha256;
        const trash = document.createElement('button');
        trash.className = 'chip trash';
        trash.textContent = '🗑';
        trash.setAttribute('aria-label', 'trash this');
        trash.addEventListener('click', () => {
          session?.windGone(e);
          const onDeck = uiA.loadedKey === `p:${sha}` || uiB.loadedKey === `p:${sha}`;
          if (!onDeck) void deletePlate(sha).then(() => crate.refresh());
          renderFeed();
          rebuildStape();
        });
        li.appendChild(trash);
      }
    }
    feedEl.appendChild(li);
  }
  for (const pl of pending) {
    const li = document.createElement('li');
    li.setAttribute('data-fid', `pv:${pl.sha256}`);
    if (activeRowId === `pv:${pl.sha256}`) li.classList.add('active');
    const who = document.createElement('b');
    who.textContent = session.who;
    who.style.color = colorOf(session.device);
    const name = document.createElement('span');
    name.className = 'faint';
    name.textContent = pl.voice ? `voice · ${fmtTime(pl.frames, pl.rate)}` : pl.name;
    const state = document.createElement('span');
    state.className = 'faint';
    state.textContent = ` · ${shareLabel(pl.sha256) || 'sending…'}`;
    li.appendChild(who);
    feedLine(li, name, state);
    const chip = document.createElement('button');
    chip.className = 'chip';
    const id = `pv:${pl.sha256}`;
    const onTape = stape.clips.find((cl) => cl.id === id) ?? null;
    const soloed = onTape !== null && stape.soloId === id && stape.dir !== 0;
    if (soloed) li.classList.add('playing');
    chip.textContent = soloed || feedPlaying?.id === id ? 'stop' : 'play';
    chip.addEventListener('click', () => {
      resume();
      if (onTape) {
        if (soloed) stape.stop();
        else stape.playClip(id);
        renderFeed();
        return;
      }
      if (feedPlaying?.id === id) {
        stopFeedAudio();
        renderFeed();
        return;
      }
      stopFeedAudio();
      void feedAudioOf(id, pl.sha256).then((buf) => {
        if (!buf) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.onended = () => {
          if (feedPlaying?.src === src) feedPlaying = null;
          renderFeed();
        };
        src.start();
        feedPlaying = { src, id };
        renderFeed();
      });
    });
    const trash = document.createElement('button');
    trash.className = 'chip trash';
    trash.textContent = '🗑';
    trash.setAttribute('aria-label', 'trash this');
    trash.addEventListener('click', () => {
      const code = session?.spool.code;
      if (code) clearIntent(code, pl.sha256);
      const onDeck = uiA.loadedKey === `p:${pl.sha256}` || uiB.loadedKey === `p:${pl.sha256}`;
      if (!onDeck) void deletePlate(pl.sha256).then(() => crate.refresh());
      renderFeed();
      rebuildStape();
    });
    li.append(chip, trash);
    feedEl.appendChild(li);
  }
  loopOverflowing(feedEl);
  renderWorld();
  feedEl.scrollTop = feedEl.scrollHeight;
}

// Whatever lands on a deck is saved to the crate as a plate — its identity
// its content hash — and a loop edit on it goes out on the link (debounced:
// a bracket drag is one word). The other side applies marks for any plate
// it holds, and live onto a deck holding the same hash: no locks yet, the
// last hand wins (owner, 2026-08-31).
async function platifyLoaded(file: File, key: string | null): Promise<string | null> {
  if (key?.startsWith('p:')) return key;
  const bytes = await file.arrayBuffer();
  const sha = await sha256(bytes);
  if (!crate.has(sha)) {
    const buf = await ctx.decodeAudioData(bytes.slice(0));
    const plate: Plate = {
      sha256: sha,
      name: file.name.replace(/\.wav$/i, ''),
      origin: 45,
      source: 'mine',
      device: session?.device ?? 'here',
      frames: buf.length,
      rate: Math.round(buf.sampleRate),
      bytes: bytes.byteLength,
      createdAt: Date.now(),
    };
    await putPlate(plate, new Blob([bytes], { type: 'audio/wav' }));
    await crate.refresh();
    sharePlate(plate);
  }
  return `p:${sha}`;
}
uiA.onLoaded = platifyLoaded;
uiB.onLoaded = platifyLoaded;

/**
 * A record that was on a deck before plates-by-hash existed sits under an
 * old key (`r:…`, `file:…`) and never reached the crate (the owner: "I'm
 * still not seeing the records I have with loops in the crate"). Adopt it:
 * a bank record's own file if the key says which, else the tape rendered
 * out — then it is a plate like any other and its tape can travel.
 */
async function platifyAttached(ui: DeckUI): Promise<void> {
  const key = ui.loadedKey;
  const d = ui.deck;
  const clip = d?.tape.clips[0]?.[0];
  if (!d || !clip || clip.stop <= clip.start || !key || key.startsWith('p:')) return;
  let file: File | null = null;
  let name: string | undefined;
  if (key.startsWith('r:')) {
    const it = crate.list().find((x) => x.kind === 'record' && `r:${x.record.id}` === key);
    if (it) {
      file = await crate.fileOf(it);
      name = it.kind === 'record' ? it.record.name : undefined;
    }
  } else if (key.startsWith('file:')) {
    name = key.split(':')[1] ?? undefined;
  }
  if (!file) {
    const r = await d.exportWav(clip.start, clip.stop);
    file = new File([r.wav as ArrayBuffer], `${name ?? 'record'}.wav`, { type: 'audio/wav' });
  }
  const newKey = await platifyLoaded(file, key);
  if (newKey) ui.adoptKey(newKey, name?.replace(/\.wav$/i, ''));
  renderCrate();
}

{
  const timers = new Map<string, number>();
  let handsTimer = 0;
  const broadcast = (key: string, marks: LoopMarks): void => {
    if (!key.startsWith('p:')) return;
    // The soft lock: hands on this tape, said over awareness — never a
    // hard lock, and it fades on its own when the hands come off.
    session?.setEditing(key.slice(2));
    clearTimeout(handsTimer);
    handsTimer = window.setTimeout(() => session?.setEditing(null), 4000);
    clearTimeout(timers.get(key));
    timers.set(
      key,
      window.setTimeout(() => {
        session?.windMarks(key.slice(2), marks);
      }, 800),
    );
  };
  uiA.onMarks = broadcast;
  uiB.onMarks = broadcast;
}

/** Whose hands are on which tape, shown on the deck holding it and in the
 *  crate. Soft: information, never a refusal. */
function renderHands(): void {
  const peers = session?.peers() ?? [];
  for (const ui of [uiA, uiB]) {
    const span = cards.get(ui === uiA ? 'deck-a' : 'deck-b')?.querySelector<HTMLElement>('.loops .hands');
    if (!span) continue;
    const key = ui.loadedKey;
    const hand = key?.startsWith('p:') ? peers.find((pr) => pr.editing === key.slice(2)) : undefined;
    span.hidden = !hand;
    if (hand) {
      span.textContent = `✋ ${hand.who} is on this tape`;
      span.style.color = colorOf(hand.device);
    }
  }
}

const seenMarks = new Set<string>();
function receiveMarks(): void {
  if (!session) return;
  for (const e of session.incomingMarks()) {
    if (seenMarks.has(e.id)) continue;
    seenMarks.add(e.id);
    const d = e.data as unknown as MarksData;
    if (!d.sha256 || !Array.isArray(d.loops)) continue;
    const key = `p:${d.sha256}`;
    saveMarks(key, d.loops);
    for (const ui of [uiA, uiB]) if (ui.loadedKey === key) ui.applyMarks(d.loops);
  }
  for (const e of session.incomingRenames()) {
    if (seenMarks.has(e.id)) continue;
    seenMarks.add(e.id);
    const d = e.data as { sha256?: string; name?: string } | undefined;
    if (!d?.sha256 || !d.name) continue;
    if (crate.has(d.sha256)) {
      void updatePlate(d.sha256, { name: d.name }).then(() => crate.refresh());
    }
  }
}

// Drag a crate item onto the session: share it — the plate goes up (if it
// has not) and a line in the feed says so. A bank record becomes a plate
// of itself first, so a friend without the bank still gets the sound.
{
  const box = el('session');
  box.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types.includes(PLATE_DRAG)) {
      e.preventDefault();
      box.classList.add('over');
    }
  });
  box.addEventListener('dragleave', () => box.classList.remove('over'));
  box.addEventListener('drop', (e) => {
    box.classList.remove('over');
    const key = e.dataTransfer?.getData(PLATE_DRAG);
    if (!key) return;
    e.preventDefault();
    const it = crate.list().find((x) => crateKey(x) === key);
    if (!it || it.kind === 'ghost' || !session) return;
    void (async () => {
      let plate: Plate | null = null;
      if (it.kind === 'plate') plate = it.plate;
      else {
        const f = await crate.fileOf(it);
        if (!f) return;
        const bytes = await f.arrayBuffer();
        const sha = await sha256(bytes);
        if (!crate.has(sha)) {
          const buf = await ctx.decodeAudioData(bytes.slice(0));
          plate = {
            sha256: sha,
            name: `${it.record.name} · ${session?.who ?? 'here'}`,
            origin: 45,
            source: 'mine',
            device: session?.device ?? 'here',
            frames: buf.length,
            rate: Math.round(buf.sampleRate),
            bytes: bytes.byteLength,
            createdAt: Date.now(),
          };
          await putPlate(plate, f);
          await crate.refresh();
        } else plate = crate.all.find((x) => x.sha256 === sha) ?? null;
      }
      if (!plate) return;
      sharePlate(plate);
      session?.note(`sharing “${plate.name}”`);
      renderFeed();
    })().catch((err: unknown) => {
      errEl.textContent = err instanceof Error ? err.message : String(err);
    });
  });
}

// The session's timeline: every take on the link end to end — a tape of
// references, in memory, derived from the same entries on every device, so
// it is synced by construction. Only what rode the link lives on it; what
// was forgotten is off it. Play it either way; drag the head (silent).
const stapeEl = el<HTMLCanvasElement>('stape');
async function stapeAudio(sha: string): Promise<AudioBuffer | null> {
  const b = await plateAudio(sha);
  if (b) return ctx.decodeAudioData(await b.arrayBuffer());
  const row = incoming.list().find((r) => r.plateSha === sha);
  return row?.previewBuffer ?? null;
}

const stape = new SessionTape(ctx, { audioOf: (sha) => stapeAudio(sha) }, () => paintStapeRow());

// An arrival wants to be HEARD, not just seen — but its sound is usually
// still downloading when the entry lands, and a suspended context cannot
// roll. So the play is queued: it fires the moment the audio is here and
// the context runs, retrying for half a minute while the app is visible.
// A tape already mid-listen is never hijacked.
let pendingAutoplay: { id: string; sha: string; until: number } | null = null;
function tryAutoplay(): void {
  const want = pendingAutoplay;
  if (!want || Date.now() > want.until) {
    pendingAutoplay = null;
    return;
  }
  if (stape.dir !== 0) {
    pendingAutoplay = null;
    return;
  }
  resume();
  void stapeAudio(want.sha).then((buf) => {
    if (pendingAutoplay?.id !== want.id) return;
    if (buf && stape.dir === 0 && ctx.state === 'running' && document.visibilityState === 'visible') {
      pendingAutoplay = null;
      stape.playClip(want.id);
      renderFeed();
      return;
    }
    window.setTimeout(tryAutoplay, 700);
  });
}

function rebuildStape(): void {
  if (!session) return;
  // Voice only (owner, 2026-08-31): the timeline is the conversation's
  // tape — spoken takes in order. Cuts and plates stay in the feed and
  // the crate; they do not ride here.
  stape.rebuild(
    session
      .feed()
      .filter((e) => e.kind === 'take' && !Session.goneOf(e) && (e.data as unknown as TakeData).voice === true)
      .map((e) => {
        const d = e.data as unknown as TakeData;
        return {
          id: e.id,
          sha: d.sha256 ?? null,
          name: d.name,
          who: d.who ?? d.device,
          device: d.device,
          voice: d.voice === true,
          secs: d.frames > 0 && d.rate > 0 ? d.frames / d.rate : 0,
          mine: d.device === session?.device,
        };
      })
      .filter((c) => c.secs > 0)
      .concat(
        pendingPlates()
          .filter((pl) => pl.voice === true)
          .map((pl) => ({
            id: `pv:${pl.sha256}`,
            sha: pl.sha256,
            name: pl.name,
            who: session?.who ?? 'here',
            device: session?.device ?? 'here',
            voice: pl.voice === true,
            secs: pl.frames > 0 && pl.rate > 0 ? pl.frames / pl.rate : 0,
            mine: true,
          }))
          .filter((c) => c.secs > 0),
      ),
  );
  // Arrivals grow in from the right: a clip this device has not seen, from
  // someone else, plays out visually at 1x while the view snaps to the
  // right edge — the tape seen growing. The first look seeds silently.
  const ids = new Set(stape.clips.map((cl) => cl.id));
  if (!stapeSeeded) {
    stapeSeeded = true;
    stapeViewEnd = stape.total;
    stapeViewTarget = stape.total;
  } else {
    for (const cl of stape.clips) {
      if (seenClipIds.has(cl.id) || cl.mine) continue;
      stapeGrowing = { id: cl.id, startMs: performance.now(), secs: cl.secs, at: cl.at };
      outbarMsg = { text: '◉ new voice from ', who: cl.who, device: cl.device, until: Date.now() + 6000 };
      // And it PLAYS as it lands (owner, 2026-08-31) — queued until its
      // sound has actually arrived and the context runs; see tryAutoplay.
      if (stape.dir === 0 && cl.sha) {
        pendingAutoplay = { id: cl.id, sha: cl.sha, until: Date.now() + 30000 };
        tryAutoplay();
      }
    }
    if (!stapeGrowing) stapeViewTarget = Math.max(stape.total, Math.min(stapeWindow(), stape.total));
  }
  seenClipIds = ids;
  paintStapeRow();
}

// Bound once: a hidden card's elements leave the DOM, so a lookup by id
// mid-render throws (the owner's "missing #chistory") — references survive.
const stapePlayBtn = el<HTMLButtonElement>('stape-play');
const stapeBackBtn = el<HTMLButtonElement>('stape-back');
const stapeStopBtn = el<HTMLButtonElement>('stape-stop');
const stapeZoomIn = el<HTMLButtonElement>('stape-zoom-in');
const stapeZoomOut = el<HTMLButtonElement>('stape-zoom-out');
const outbarStatusEl = el('outbar-status');
const outbarNoteEl = el('outbar-note');

// The tape's view: how many seconds the strip shows (null fits the whole
// tape), where its right edge sits (eased — a new message snaps the view
// to the growing end), and what is growing in from the right.
const STAPE_ZOOMS: (number | null)[] = [null, 120, 60, 30, 15, 8];
let stapeZoomIdx = 0;
let stapeViewEnd = 0;
let stapeViewTarget = 0;
let stapeGrowing: { id: string; startMs: number; secs: number; at: number } | null = null;
let outbarMsg: { text: string; who: string; device: string; until: number } | null = null;
let stapeSeeded = false;
let lastSolo: string | null = null;
let lastStapeDir = 0;
let seenClipIds = new Set<string>();

function stapeWindow(): number {
  const z = STAPE_ZOOMS[stapeZoomIdx];
  return z ?? Math.max(stape.total, 0.001);
}

function stapeStep(d: number): void {
  stapeZoomIdx = Math.max(0, Math.min(STAPE_ZOOMS.length - 1, stapeZoomIdx + d));
  const win = stapeWindow();
  stapeViewTarget = stape.total <= win ? win : Math.min(Math.max(stape.head + win * 0.2, win), stape.total);
}

function paintStapeRow(): void {
  stapePlayBtn.classList.toggle('on', stape.dir > 0);
  stapeBackBtn.classList.toggle('on', stape.dir < 0);
  const clip = stape.clips.find((c) => stape.head >= c.at && stape.head < c.at + c.secs) ?? null;
  outbarStatusEl.textContent =
    stape.total > 0
      ? `${stape.dir > 0 ? 'playing ▸' : stape.dir < 0 ? 'playing ◂' : 'stopped'} · ${String(stape.clips.length)} voice take${stape.clips.length === 1 ? '' : 's'} · ${fmtTime(Math.round(stape.total * 48000), 48000)} of tape · at ${fmtTime(Math.round(stape.head * 48000), 48000)}`
      : 'nothing on the tape yet — voice lands here as it is sent';
  if (outbarMsg && Date.now() > outbarMsg.until) outbarMsg = null;
  outbarNoteEl.textContent = '';
  const noteWho = (prefix: string, who: string, device: string): void => {
    outbarNoteEl.append(prefix);
    const b = document.createElement('b');
    b.textContent = who;
    b.style.color = colorOf(device);
    outbarNoteEl.appendChild(b);
  };
  if (outbarMsg) noteWho(outbarMsg.text, outbarMsg.who, outbarMsg.device);
  else if (stape.total > 0 && clip) noteWho('under the head: ', clip.who, clip.device);
}

function drawStape(): void {
  const c = stapeEl;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(c.clientWidth * dpr));
  const h = Math.max(1, Math.round(c.clientHeight * dpr));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const g = c.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, w, h);
  if (stape.total <= 0) return;
  const win = stapeWindow();
  // A message growing in owns the right edge; playback keeps the head in
  // view; otherwise the view rests on its target.
  let grownEnd: number | null = null;
  if (stapeGrowing) {
    const grown = Math.min(stapeGrowing.secs, (performance.now() - stapeGrowing.startMs) / 1000);
    grownEnd = stapeGrowing.at + grown;
    stapeViewTarget = Math.max(grownEnd, win);
    if (grown >= stapeGrowing.secs) {
      stapeGrowing = null;
      stapeViewTarget = Math.max(stape.total, win);
    }
  } else if (stape.dir !== 0) {
    const start = stapeViewEnd - win;
    if (stape.head > stapeViewEnd - win * 0.1 || stape.head < start + win * 0.05) {
      stapeViewTarget = Math.min(Math.max(stape.head + win * 0.5, win), Math.max(stape.total, win));
    }
  }
  // Clamped to the tape's edges: the window never shows past the start or
  // the end. A tape shorter than the window hugs the start.
  stapeViewTarget = stape.total <= win ? win : Math.min(Math.max(stapeViewTarget, win), stape.total);
  stapeViewEnd += (stapeViewTarget - stapeViewEnd) * 0.22;
  if (Math.abs(stapeViewEnd - stapeViewTarget) < 0.01) stapeViewEnd = stapeViewTarget;
  stapeViewEnd = stape.total <= win ? Math.min(stapeViewEnd, win) : Math.min(Math.max(stapeViewEnd, win), stape.total);
  const start = stapeViewEnd - win;
  const xOf = (t: number): number => ((t - start) / win) * w;
  for (const clip of stape.clips) {
    const end = stapeGrowing && clip.id === stapeGrowing.id && grownEnd !== null ? grownEnd : clip.at + clip.secs;
    const x0 = xOf(clip.at);
    const x1 = xOf(end);
    if (x1 < -2 || x0 > w + 2) continue;
    const sounding = stape.dir !== 0 && stape.head >= clip.at && stape.head < clip.at + clip.secs;
    g.globalAlpha = sounding ? 0.9 : 0.55;
    g.fillStyle = colorOf(clip.device);
    g.fillRect(x0 + 1, h * 0.14, Math.max(1, x1 - x0 - 2), h * 0.72);
    g.globalAlpha = 1;
    if (clip.voice) {
      g.fillStyle = 'rgba(224, 165, 61, 0.9)';
      g.fillRect(x0 + 1, h * 0.14, Math.max(1, x1 - x0 - 2), Math.max(1, h * 0.06));
    }
  }
  const hx = Math.round(xOf(stape.head));
  if (hx >= -2 && hx <= w + 2) {
    g.fillStyle = '#ffffff';
    g.fillRect(hx - 1, 0, 2, h);
  }
}

{
  // One finger drags the head; two fingers pinch the zoom, ratcheted —
  // each third-again wider (or narrower) clicks one level.
  const fingers = new Map<number, number>();
  let pinchBase: number | null = null;
  const seekTo = (clientX: number): void => {
    const r = stapeEl.getBoundingClientRect();
    const win = stapeWindow();
    const start = stapeViewEnd - win;
    stape.seek(start + ((clientX - r.left) / Math.max(1, r.width)) * win);
  };
  stapeEl.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, e.clientX);
    if (fingers.size === 2) {
      const [a, b] = Array.from(fingers.values());
      pinchBase = Math.max(20, Math.abs((a ?? 0) - (b ?? 0)));
    } else if (fingers.size === 1) seekTo(e.clientX);
    try {
      stapeEl.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic */
    }
  });
  stapeEl.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, e.clientX);
    if (fingers.size >= 2 && pinchBase !== null) {
      const [a, b] = Array.from(fingers.values());
      const dist = Math.max(20, Math.abs((a ?? 0) - (b ?? 0)));
      const ratio = dist / pinchBase;
      if (ratio > 1.3) {
        stapeStep(1);
        pinchBase = dist;
      } else if (ratio < 0.77) {
        stapeStep(-1);
        pinchBase = dist;
      }
      return;
    }
    if (fingers.size === 1) seekTo(e.clientX);
  });
  const up = (e: PointerEvent): void => {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinchBase = null;
  };
  stapeEl.addEventListener('pointerup', up);
  stapeEl.addEventListener('pointercancel', up);
  stapeZoomIn.addEventListener('click', () => stapeStep(1));
  stapeZoomOut.addEventListener('click', () => stapeStep(-1));
  stapePlayBtn.addEventListener('click', () => {
    resume();
    stape.play(1);
  });
  stapeBackBtn.addEventListener('click', () => {
    resume();
    stape.play(-1);
  });
  stapeStopBtn.addEventListener('click', () => stape.stop());
}

// -------------------------------------------------------------- the links desk
//
// Every link this device knows (the spools SDK keeps the spools; we keep
// who was there and how much tape beside them): get back to one, forget
// one, start fresh — and, for a testing bench drowning in leftovers, burn
// everything on this device. Forgetting is per device, never per peer.
const linksDesk = el('linksdesk');
const linksList = el('linkslist');
const linksToggle = el<HTMLButtonElement>('links-toggle');
const burnBtn = el<HTMLButtonElement>('burn');

function noteLinkMeta(): void {
  const s = session;
  if (!s) return;
  const meta = readMeta(s.spool.code) ?? { who: [], takes: 0, lastSeen: 0 };
  const names = new Set(meta.who);
  names.add(s.who);
  for (const pr of s.peers()) names.add(pr.who);
  writeMeta(s.spool.code, {
    who: Array.from(names).slice(-8),
    takes: s.feed().filter((e) => e.kind === 'take').length,
    lastSeen: Date.now(),
  });
}

async function renderLinksDesk(): Promise<void> {
  if (linksDesk.hidden) return;
  const rows = (await deskLinks()).filter((r) => r.code !== satchelCode());
  linksList.textContent = '';
  const now = Date.now();
  for (const row of rows.slice(0, 12)) {
    const li = document.createElement('li');
    const code = document.createElement('span');
    code.className = 'lcode';
    code.textContent = row.label ?? row.code;
    code.title = row.code;
    li.appendChild(code);
    if (session && row.code === session.spool.code) {
      const here = document.createElement('span');
      here.className = 'lhere';
      here.textContent = 'this one';
      li.appendChild(here);
    }
    const who = document.createElement('span');
    who.className = 'lwho';
    if (session && row.code === session.spool.code) {
      // The room you are IN shows its live presence, not stale metadata.
      const add = (t: string, c?: string): void => {
        const sp = document.createElement('span');
        sp.textContent = t;
        if (c) {
          sp.style.color = c;
          sp.style.fontWeight = '700';
        }
        who.appendChild(sp);
      };
      add('here now: ');
      add(session.who, colorOf(session.device));
      for (const pr of session.peers()) {
        add(', ');
        add(pr.who, colorOf(pr.device));
      }
      const takes = row.meta?.takes ?? 0;
      if (takes) add(` · ${String(takes)} take${takes === 1 ? '' : 's'}`);
    } else {
      const m = row.meta;
      const ago = m ? Math.round((now - m.lastSeen) / 60000) : null;
      who.textContent = m
        ? `${m.who.join(', ')} · ${String(m.takes)} take${m.takes === 1 ? '' : 's'}${ago !== null ? ` · ${ago < 60 ? `${String(ago)}m` : `${String(Math.round(ago / 60))}h`} ago` : ''}`
        : 'never opened here';
    }
    li.appendChild(who);
    if (row.link && (!session || row.code !== session.spool.code)) {
      const open = document.createElement('button');
      open.textContent = 'open';
      open.addEventListener('click', () => {
        location.href = row.link ?? '';
        location.reload();
      });
      li.appendChild(open);
    }
    const forget = document.createElement('button');
    forget.textContent = 'forget';
    forget.addEventListener('click', () => {
      void (async () => {
        if (session && row.code === session.spool.code) {
          // Forgetting the link under our feet: leave it, drop its local
          // copy, and start fresh. Peers keep theirs.
          await session.spool.leave();
          session = null;
          await forgetLink(row.code);
          location.replace(location.pathname);
          return;
        }
        await forgetLink(row.code);
        await renderLinksDesk();
      })().catch((err: unknown) => {
        errEl.textContent = err instanceof Error ? err.message : String(err);
      });
    });
    li.appendChild(forget);
    linksList.appendChild(li);
  }
  if (rows.length === 0) linksList.textContent = 'no links known here';
}

linksToggle.addEventListener('click', () => {
  linksDesk.hidden = !linksDesk.hidden;
  linksToggle.classList.toggle('on', !linksDesk.hidden);
  void renderLinksDesk();
});
// A fresh room is minted with its rack policy (UX-006): the choice and this
// desk as its preset wait in sessionStorage across the reload, and the boot
// winds the mint into the new spool. "Just a link" stays a bare, unminted
// room — the old door, kept.
const MINT_KEY = 'syrup.mint.v1';
const linkNewBtn = el<HTMLButtonElement>('link-new');
/** The chips for a fresh room: its rack policy, with `preset` (this desk, or a kept one) as its rack. */
function newRoomCeremony(x: number, y: number, preset: RackPreset, from: string): void {
  const go = (policy: RackPolicy | null): void => {
    try {
      if (policy) sessionStorage.setItem(MINT_KEY, JSON.stringify({ rack: policy, preset }));
      else sessionStorage.removeItem(MINT_KEY);
    } catch {
      /* fine */
    }
    noteLinkMeta();
    location.replace(location.pathname);
  };
  openAt(
    x,
    y,
    [
      ...POLICIES.map((pol): MenuItem => ({ kind: 'action', label: `a fresh room — rack ${pol}`, hint: `${POLICY_HINT[pol]}; ${from} is its preset`, run: () => go(pol) })),
      { kind: 'sep' },
      { kind: 'action', label: 'just a fresh link', hint: 'no rack minted — anyone with the key may mint it later', run: () => go(null) },
    ],
    'newlink',
  );
}
linkNewBtn.addEventListener('click', () => {
  const r = linkNewBtn.getBoundingClientRect();
  newRoomCeremony(r.left, r.bottom, snapshot(layout), 'this desk');
});

// Burn everything on this device: two taps, then the tapes, the plates,
// the links and every syrup setting go — the OPFS trees, the IndexedDB
// databases, the localStorage keys. Peers' copies are their own.
const doBurn = (): void => {
  burnBtn.disabled = true;
  burnBtn.textContent = 'burning…';
  void (async () => {
    // Let go of the tapes first: the OPFS handles are exclusive.
    for (const d of [uiA.deck, uiB.deck, cassette.deck, listener.deck]) if (d) releaseDeck(d);
    await session?.spool.leave().catch(() => undefined);
    session = null;
    await new Promise((r) => setTimeout(r, 300));
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry('v1', { recursive: true }).catch(() => undefined);
    } catch {
      /* fine */
    }
    const dbs = (await indexedDB.databases?.()) ?? [];
    await Promise.all(
      dbs.map(
        (db) =>
          new Promise<void>((resolve) => {
            if (!db.name) {
              resolve();
              return;
            }
            const req = indexedDB.deleteDatabase(db.name);
            req.onsuccess = req.onerror = req.onblocked = () => resolve();
          }),
      ),
    );
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('syrup.') || k.startsWith('spool')) localStorage.removeItem(k);
    }
    location.replace(location.pathname);
  })().catch(() => {
    location.replace(location.pathname);
  });
};
holdKey(burnBtn, {
  ms: 1600,
  help: 'hold to burn — every tape, plate, link and setting on THIS device',
  arm: 'holding — it all burns if you stay…',
  fire: doBurn,
});

// Say something: a note on the link, from the session card.
const sayInput = el<HTMLInputElement>('say');

/** Presence in the bars themselves: the input and the talk key call you by
 *  name — "type something, mango" — so whose hands these are is never in
 *  doubt (owner, 2026-08-31). No name yet, plain words. */
function paintPresence(): void {
  const name = deviceName().trim();
  sayInput.placeholder = `type something, ${name}`;
  const t = el<HTMLButtonElement>('talk');
  if (!t.classList.contains('rec')) t.textContent = `hold to talk, ${name}`;
}

/** The console's voice: every notice rolls onto the notice tape (the old
 *  word fast-forwards off, never to return) and into the history. */
const noticeLog: { at: number; text: string }[] = [];
function tickerHelp(text: string, color = '#e0a53d'): void {
  noticeTape.say(text, color);
  noticeLog.unshift({ at: Date.now(), text });
  if (noticeLog.length > 60) noticeLog.length = 60;
  paintNoticeLog();
}
function paintNoticeLog(): void {
  const ol = el('noticelog');
  if (ol.hidden) return;
  ol.textContent = '';
  for (const n of noticeLog.slice(0, 40)) {
    const li = document.createElement('li');
    const t = new Date(n.at);
    li.textContent = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')} ${n.text}`;
    ol.appendChild(li);
  }
}

/** A key you must HOLD: a tap only asks the ticker to explain. */
function holdKey(btn: HTMLButtonElement, spec: { help: string; arm: string; ms?: number; fire: () => void }): void {
  const ms = spec.ms ?? 900;
  let t: number | null = null;
  const clear = (): void => {
    if (t !== null) window.clearTimeout(t);
    t = null;
    btn.classList.remove('arming');
  };
  btn.addEventListener('pointerdown', (e) => {
    clear();
    btn.classList.add('arming');
    tickerHelp(spec.arm);
    t = window.setTimeout(() => {
      clear();
      spec.fire();
    }, ms);
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic */
    }
  });
  const up = (): void => {
    if (t !== null) {
      clear();
      tickerHelp(spec.help);
    }
  };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', () => clear());
}

/** First join: the chat asks "what is your name?" and nothing talks until
 *  it is stamped (owner, 2026-08-31). The first words typed ARE the name. */
function stampName(raw: string): void {
  setDeviceName(raw);
  // The name came in through the chat box — clear it, or the next send
  // would say it out loud.
  sayInput.value = '';
  whoami.value = deviceName();
  session?.hello();
  renderLink();
  paintPresence();
}
// ------------------- the satchel, lite (VISION: spells learned by use;
// localStorage until the satchel becomes a spool of its own)
const SPELLS_KEY = 'syrup.spells.v1';
function spells(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SPELLS_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}
function hasSpell(w: string): boolean {
  return spells().includes(w);
}
function learnSpellLocal(w: string): void {
  try {
    localStorage.setItem(SPELLS_KEY, JSON.stringify([...new Set([...spells(), w])]));
  } catch {
    /* fine */
  }
}
function learnSpell(w: string): void {
  learnSpellLocal(w);
  void openSatchel(true).then((st) => {
    if (st && !st.entries.some((e) => e.kind === 'spell' && e.body === w)) st.wind({ kind: 'spell', body: w, data: {} });
  });
}

// The satchel as a SPOOL (VISION): spells and keys, yours, rewindable.
// Its link stays on this device; localStorage remains the fast cache.
const SATCHEL_LINK_KEY = 'syrup.satchel.v1';
let satchel: Spool | null = null;
function satchelCode(): string | null {
  try {
    const l = localStorage.getItem(SATCHEL_LINK_KEY);
    return l ? (parseSpoolLink(l)?.code ?? null) : null;
  } catch {
    return null;
  }
}
async function openSatchel(create: boolean): Promise<Spool | null> {
  if (satchel) return satchel;
  let link: string | null = null;
  try {
    link = localStorage.getItem(SATCHEL_LINK_KEY);
  } catch {
    /* fine */
  }
  try {
    if (link) satchel = await openSpool(link, { author: deviceName() || 'me' });
    else if (create) {
      satchel = await newSpool({ author: deviceName() || 'me' });
      try {
        localStorage.setItem(SATCHEL_LINK_KEY, satchel.share());
      } catch {
        /* fine */
      }
    }
  } catch {
    return null;
  }
  if (satchel) {
    // Spells wound elsewhere (another device, a gift) come home to the cache.
    const inSatchel = satchel.entries.filter((e) => e.kind === 'spell').map((e) => e.body);
    const fresh = inSatchel.filter((w) => !hasSpell(w));
    if (fresh.length > 0) {
      for (const w of fresh) learnSpellLocal(w);
      paintStage();
    }
  }
  return satchel;
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
async function wordKey(word: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`key:${word}`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
/** The gift rides SEALED under the word itself: reading the room's raw
 *  entries reveals nothing — speaking the word is the only way in. */
async function sealGift(word: string, gift: Record<string, string>): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await wordKey(word), new TextEncoder().encode(JSON.stringify(gift))));
  const all = new Uint8Array(iv.length + ct.length);
  all.set(iv);
  all.set(ct, 12);
  return btoa(String.fromCharCode(...all));
}
async function openGift(word: string, box: string): Promise<{ spell?: string; link?: string; note?: string } | null> {
  try {
    const all = Uint8Array.from(atob(box), (ch) => ch.charCodeAt(0));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await wordKey(word), all.slice(12));
    return JSON.parse(new TextDecoder().decode(pt)) as { spell?: string; link?: string; note?: string };
  } catch {
    return null;
  }
}
/** What a hidden word may teach — junk words never enter the vocabulary. */
const GRANTABLE = ['/world', '/branch', '/key', '/hide', '/name', '/me', '/mount', '/disc', '/scene', '/instrument'];

// ------------- THE NEWBORN (owner, 2026-09-01). You cannot name yourself:
// the app names you at birth. And you are born to almost nothing — one
// ticker — and EARN the rest: the first touch wakes the terminal (and asks
// the mic question once, now, so hold-to-talk never interrupts later); the
// first words wake the world. Full mode ignores the ladder entirely.
if (!deviceName()) setDeviceName(generateCode().split('-').slice(0, 2).join('-'));
const AWAKE_KEY = 'syrup.awake.v1';
let awakeLevel = ((): number => {
  try {
    const v = Number(localStorage.getItem(AWAKE_KEY) ?? '0');
    if (v >= 2 || spells().length > 0) return 2;
    return Math.max(0, Math.min(2, v));
  } catch {
    return 2;
  }
})();
function paintAwake(): void {
  document.body.classList.toggle('awake-0', awakeLevel === 0);
  document.body.classList.toggle('awake-1', awakeLevel === 1);
}
function setAwake(n: number): void {
  if (n <= awakeLevel) return;
  awakeLevel = n;
  try {
    localStorage.setItem(AWAKE_KEY, String(n));
  } catch {
    /* fine */
  }
  paintAwake();
  // The room may have been waiting to speak until there was a console.
  if (session) watchScene();
}
paintAwake();
document.addEventListener(
  'pointerdown',
  () => {
    if (awakeLevel !== 0) return;
    setAwake(1);
    void navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((st) => {
        st.getTracks().forEach((t) => {
          t.stop();
        });
      })
      .catch(() => undefined);
  },
  { passive: true },
);
/** Triggers this device already fired, by entry id — remembered across
 *  loads (ADVENTURE §9: private state lives beside the spells), so a
 *  whisper answers once and phase B's `when: fired` has ground to stand on. */
const FIRED_KEY = 'syrup.fired.v1';
const firedTriggers = new Set<string>(
  ((): string[] => {
    try {
      return JSON.parse(localStorage.getItem(FIRED_KEY) ?? '[]') as string[];
    } catch {
      return [];
    }
  })(),
);
function markFired(id: string): void {
  firedTriggers.add(id);
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify([...firedTriggers].slice(-400)));
  } catch {
    /* fine */
  }
}

// Words of power: the room's spool can be read by anyone in it, so a
// trigger is stored as a HASH — speaking the word is the only way in.
const TRIGGERS: { hash: string; spells: string[] }[] = [{ hash: '184858a00fd7971f810848266ebcecee5e8b69972c5ffaed622f5ee078671aed', spells: ['/world', '/branch', '/key', '/hide', '/mount', '/disc'] }];
async function speakTrigger(said: string): Promise<void> {
  const norm = said.trim().toLowerCase();
  const hex = await sha256Hex(norm);
  for (const t of TRIGGERS) {
    if (t.hash !== hex) continue;
    const fresh = t.spells.filter((sp) => !hasSpell(sp));
    if (fresh.length === 0) continue;
    for (const sp of fresh) learnSpell(sp);
    tickerHelp(`✨ a word of power — you learned ${fresh.join(' and ')}`, '#e0a53d');
    paintStage();
  }
  // The room's own hidden words (VISION: user-authored triggers).
  const sess = session;
  if (!sess) return;
  const mhex = await sha256Hex(`match:${norm}`);
  for (const e of sess.spool.entries) {
    // A crossed-out trigger is retired (CHARTER §61's open edge, closed).
    if (e.kind !== 'trigger' || Session.goneOf(e)) continue;
    const d = e.data as { match?: string; box?: string } | undefined;
    if (d?.match !== mhex || !d.box || firedTriggers.has(e.id)) continue;
    markFired(e.id);
    const gift = await openGift(norm, d.box);
    if (!gift) continue;
    if (gift.spell && GRANTABLE.includes(gift.spell)) {
      if (hasSpell(gift.spell)) {
        tickerHelp(`the word stirs, but ${gift.spell} is already yours`);
      } else {
        learnSpell(gift.spell);
        tickerHelp(`✨ the word unlocks — you learned ${gift.spell}`, '#e0a53d');
        paintStage();
      }
    } else if (gift.link) {
      const lk = parseSpoolLink(gift.link);
      if (lk) {
        rememberLink(lk.code, lk.link);
        void openSatchel(true).then((st) => {
          if (st && !st.entries.some((x) => x.kind === 'item' && (x.data as { link?: string } | undefined)?.link === lk.link)) {
            st.wind({ kind: 'item', body: `a key to ${lk.code}`, data: { item: 'key', link: lk.link } });
          }
        });
        tickerHelp(`🗝 a hidden key — ${lk.code} is on your ring`, '#7ee787');
        void renderLinksDesk();
        void refreshLinkSpindle().then(() => {
          renderFeed();
        });
      }
    } else if (gift.note) {
      tickerHelp(`🕯 a whisper: ${gift.note}`, '#cdbcd9');
    }
  }
}

// ------------- THE PLAYABLE FLOOR (ADVENTURE §5, phase A). A room that
// holds a scene narrates itself; its choices are chips that SAY words; four
// bare verbs live only where a scene does. Text is the floor, never the
// ceiling: a client without chips can always just type.

/** Narration: the first sentence rides the notice tape (the starter tier,
 *  cramped on purpose — ADVENTURE §8), the whole body waits in the log. */
function narrate(text: string, color = '#cdbcd9'): void {
  const firstLine = text.split('\n')[0] ?? text;
  const first = /^(.*?[.!?…])(\s|$)/.exec(firstLine)?.[1] ?? firstLine;
  noticeTape.say(first.trim(), color);
  noticeLog.unshift({ at: Date.now(), text });
  if (noticeLog.length > 60) noticeLog.length = 60;
  paintNoticeLog();
}
/** A line for the log only — the tape keeps whatever it was saying. */
function narrateAside(text: string): void {
  noticeLog.unshift({ at: Date.now(), text });
  if (noticeLog.length > 60) noticeLog.length = 60;
  paintNoticeLog();
}

const choiceRow = el('choices');
/** The scene's choices, as chips: tapping one SAYS its words through the
 *  console's own mouth — no second event system (ADVENTURE §3). */
function paintChoices(): void {
  const sc = session?.scene() ?? null;
  const choices = ((sc?.data as { choices?: Choice[] } | undefined)?.choices ?? []).filter((c) => typeof c.say === 'string' && c.say.trim());
  choiceRow.textContent = '';
  choiceRow.hidden = choices.length === 0;
  for (const c of choices.slice(0, 8)) {
    const b = document.createElement('button');
    b.textContent = c.label?.trim() || c.say;
    b.setAttribute('data-say', c.say);
    b.addEventListener('click', () => {
      pendingShare = null;
      pendingBranch = null;
      sayInput.value = c.say;
      sayIt();
      paintHints();
    });
    choiceRow.appendChild(b);
  }
}

/** The ways on, each wearing its grade honestly: a locked door in prose is
 *  a hook, not a bug report (ADVENTURE §5). */
function waysOn(): string {
  const sess = session;
  if (!sess) return '';
  const doors = sess.doors().map((d) => {
    const lk = parseSpoolLink(d.link);
    const open = lk ? linkHasKey(ringFlip(lk).link) : false;
    return `${d.name || (lk?.code ?? 'somewhere')}${open ? '' : ' 🔒'}`;
  });
  return doors.length > 0 ? `ways on: ${doors.join(' · ')}` : 'no way on but the way you came';
}
function lyingHere(): string | null {
  const sess = session;
  if (!sess) return null;
  const things = sess.items().map((e) => {
    const lk = parseSpoolLink((e.data as { link?: string } | undefined)?.link ?? '');
    const held = lk ? spoolRows.some((r) => r.code === lk.code && r.link && linkHasKey(r.link)) : false;
    return `🗝 ${e.body || 'something'}${held ? ' (on your ring)' : ''}`;
  });
  return things.length > 0 ? `lying here: ${things.join(' · ')}` : null;
}

/** Speak the room: the scene, then the ways on, then what lies about. */
function narrateScene(): boolean {
  const sc = session?.scene() ?? null;
  if (!sc) return false;
  narrate(sc.body);
  narrateAside(waysOn());
  const lying = lyingHere();
  if (lying) narrateAside(lying);
  paintChoices();
  return true;
}

/** The room speaks first (ADVENTURE §11): on arrival — and again whenever
 *  its scene changes under you, so an author editing live is heard live.
 *  Nothing before the terminal exists: at awake 0 the words wait. */
let narratedScene: string | null = null;
function watchScene(): void {
  // The playable floor is the session app's: the instrument does not narrate.
  if (!basic) return;
  const sess = session;
  if (!sess) return;
  const sc = sess.scene();
  const id = sc?.id ?? null;
  if (id === narratedScene) return;
  if (sc && awakeLevel === 0) return;
  narratedScene = id;
  if (sc) narrateScene();
  else paintChoices();
}

/** The parser that is barely a parser: reading is silent, speaking is
 *  loud. Returns how the words were handled, or null for plain speech. */
function playVerb(text: string): 'silent' | 'loud' | null {
  if (!basic) return null;
  const sess = session;
  if (!sess || !sess.scene()) return null;
  const m = /^(look|l|inventory|i|go|take)\b:?\s*(.*)$/i.exec(text.trim());
  if (!m) return null;
  const verb = (m[1] ?? '').toLowerCase();
  const rest = (m[2] ?? '').trim();
  if (verb === 'look' || verb === 'l') {
    if (rest) return null;
    narrateScene();
    return 'silent';
  }
  if (verb === 'inventory' || verb === 'i') {
    if (rest) return null;
    const words = spells();
    const keys = spoolRows.filter((r) => r.link && linkHasKey(r.link) && r.code !== sess.spool.code).map((r) => r.label ?? r.code);
    narrate(`you carry ${words.length > 0 ? words.join(' ') : 'no words yet'} · on your ring: ${keys.length > 0 ? keys.join(', ') : 'nothing'}`);
    return 'silent';
  }
  if (verb === 'go') {
    if (!rest) return null;
    const want = rest.toLowerCase();
    const door = sess.doors().find((d) => d.name.toLowerCase() === want) ?? sess.doors().find((d) => d.name.toLowerCase().startsWith(want));
    sess.note(text);
    const lk = door ? parseSpoolLink(door.link) : null;
    if (lk) {
      const held = ringFlip(lk);
      if (!linkHasKey(held.link)) narrate(`${door?.name ?? lk.code} is locked. you hold no key — keys come from people`);
      else handleCommand(`/go ${held.link}`);
    } else {
      handleCommand(`/go ${rest}`);
    }
    return 'loud';
  }
  if (verb === 'take') {
    if (!rest) return null;
    const want = rest.toLowerCase();
    const items = sess.items();
    const it = items.find((e) => e.body.toLowerCase() === want) ?? items.find((e) => e.body.toLowerCase().includes(want)) ?? (want === 'key' || want === 'the key' ? items[0] : undefined);
    if (!it) return null;
    sess.note(text);
    takeItem(it);
    return 'loud';
  }
  return null;
}

/** Take a thing lying in the room — the word form and the chip share this.
 *  Taking does not consume (CHARTER §59): every solver gets the key. */
function takeItem(e: Entry): void {
  const di = e.data as { link?: string } | undefined;
  const lk = di?.link ? parseSpoolLink(di.link) : null;
  if (!lk) {
    tickerHelp(`${e.body || 'that'} will not be picked up`);
    return;
  }
  rememberLink(lk.code, lk.link);
  void openSatchel(true).then((st) => {
    if (st && !st.entries.some((x) => x.kind === 'item' && (x.data as { link?: string } | undefined)?.link === lk.link)) {
      st.wind({ kind: 'item', body: e.body || `a key to ${lk.code}`, data: { item: 'key', link: lk.link } });
    }
  });
  tickerHelp(`🗝 ${e.body || 'the key'} is on your ring now`, '#7ee787');
  void renderLinksDesk();
  // The ring refresh is what flips every sealed door to this room —
  // repaint the feed once it lands.
  void refreshLinkSpindle().then(() => {
    renderFeed();
  });
}

/** `/scene` grammar: prose, with any [ bracketed ] phrases lifted out as
 *  choices — the chips say exactly what the brackets held. */
function parseSceneText(arg: string): { body: string; choices: Choice[] } {
  const choices: Choice[] = [];
  const body = arg
    .replace(/\[([^\]]+)\]/g, (_m, inner: string) => {
      const say = inner.replace(/\s+/g, ' ').trim();
      if (say) choices.push({ say });
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { body, choices: choices.slice(0, 8) };
}

/** A spool link, found in pasted or typed text. */
function parseSpoolLink(text: string): { code: string; link: string } | null {
  const m = /https?:\/\/\S+#spool=\S+/.exec(text);
  if (!m) return null;
  try {
    const u = new URL(m[0]);
    const code = new URLSearchParams(u.hash.slice(1)).get('spool');
    return code ? { code, link: m[0] } : null;
  } catch {
    return null;
  }
}

/** Does a link carry the key, or only the door? */
function linkHasKey(link: string): boolean {
  return /[#&]k=/.test(link);
}

/** The sealed grade: the same door, the key withheld — whoever holds this
 *  knows the room exists and where it rendezvous, and cannot open it. */
function sealLink(link: string): string {
  try {
    const u = new URL(link);
    const h = new URLSearchParams(u.hash.slice(1));
    h.delete('k');
    u.hash = h.toString() ? `#${h.toString()}` : '';
    return u.toString();
  } catch {
    return link;
  }
}

/** THE SPOOL HEAD (VISION: the time-splice head, first body): mount a
 *  spool's whole life onto a deck as a scratchable record. Read-only by
 *  nature — the print is a copy, the spool untouched. The seam wears an
 *  audible splice: a pitch droop into a crossfade back to the head, so
 *  every pass modulates on the point where it was broken. Printing runs
 *  at 1x — the day upstream's import op (T-035) lands, that cost goes. */
async function mountSpool(name: string, which: 'a' | 'b'): Promise<void> {
  const viaLink = parseSpoolLink(name);
  const found = viaLink ?? spoolRows.find((r) => r.code === name || r.label === name || r.code.includes(name));
  const link = found && 'link' in found ? found.link : viaLink?.link;
  if (!found || !link) {
    tickerHelp(`no spool called "${name}" on your ring`);
    return;
  }
  if (!linkHasKey(link)) {
    tickerHelp(`${found.code} is a locked door — you hold no key`);
    return;
  }
  const label = ('label' in found ? found.label : undefined) ?? found.code;
  tickerHelp(`⟲ listening to ${label} — gathering its takes…`, '#cdbcd9');
  try {
    const sp = await openSpool(link, { author: deviceName() || 'a head', persist: false });
    const started = Date.now();
    let lastN = -1;
    while (Date.now() - started < 8000) {
      const n = sp.entries.length;
      if (n === lastN && Date.now() - started > 2500) break;
      lastN = n;
      await new Promise((r) => setTimeout(r, 700));
    }
    const takes = sp.entries.filter((e) => e.kind === 'take' && !Session.goneOf(e));
    const buffers: AudioBuffer[] = [];
    for (const e of takes) {
      const d = e.data as { sha256?: string } | undefined;
      let buf: AudioBuffer | null = null;
      if (d?.sha256) {
        const local = await plateAudio(d.sha256);
        if (local) buf = await ctx.decodeAudioData(await local.arrayBuffer());
      }
      if (!buf) {
        const ptr = Session.wavOf(e);
        if (ptr) {
          const bytes = await fetchTakeWav(ptr);
          if (bytes) buf = await ctx.decodeAudioData(bytes);
        }
      }
      if (buf) buffers.push(buf);
    }
    void sp.leave().catch(() => undefined);
    if (buffers.length === 0) {
      tickerHelp(`nothing rides ${label}'s tape — no takes to mount`);
      return;
    }
    // the whole life, end to end, mono at the context rate
    const total = buffers.reduce((a, b) => a + b.length, 0);
    const out = ctx.createBuffer(1, total, ctx.sampleRate);
    const o = out.getChannelData(0);
    let at = 0;
    for (const b of buffers) {
      const ch = b.numberOfChannels;
      for (let i = 0; i < b.length; i += 1) {
        let v = 0;
        for (let cch = 0; cch < ch; cch += 1) v += b.getChannelData(cch)[i] ?? 0;
        o[at + i] = v / ch;
      }
      at += b.length;
    }
    // BAKE THE SEAM: over the last ~350ms the head drags (pitch droops to
    // ~94%), and the final ~120ms crossfades into the loop's first breath.
    const W = Math.min(Math.floor(ctx.sampleRate * 0.35), Math.floor(total / 3));
    const F = Math.min(Math.floor(ctx.sampleRate * 0.12), Math.floor(W / 2));
    if (W > 256) {
      const tail = o.slice(total - W);
      let pos = 0;
      for (let i = 0; i < W; i += 1) {
        const rate = 1 - 0.06 * (i / W);
        pos += rate;
        const j = Math.min(W - 1, Math.floor(pos));
        o[total - W + i] = tail[j] ?? 0;
      }
      for (let i = 0; i < F; i += 1) {
        const f = i / F;
        const k = total - F + i;
        o[k] = (o[k] ?? 0) * (1 - f) + (o[i] ?? 0) * f;
      }
    }
    const enc = encodeWav(out);
    const secs = Math.round(total / ctx.sampleRate);
    const ui = which === 'a' ? uiA : uiB;
    // The deck may still be spinning up (ui.put would skip SILENTLY) —
    // the head waits for it, and says so if it never arrives.
    if (!(await ui.ready())) {
      tickerHelp(`deck ${which.toUpperCase()} never spun up — the mount cannot land`);
      return;
    }
    tickerHelp(`⟲ printing ${label} at 1x — ${String(secs)}s of tape rides in real time`, '#e0a53d');
    const r = await ui.put(new File([enc.wav], `${label}.wav`, { type: 'audio/wav' }), 90, 45, `s:${found.code}`);
    if (r === 'printed') tickerHelp(`⟲ ${label} rides deck ${which.toUpperCase()} — its whole life loops; the seam wears its splice`, '#7ee787');
    else tickerHelp(`the mount slipped off deck ${which.toUpperCase()} — ${r === 'failed' ? 'the print failed' : 'the deck was taken mid-wait'}`);
  } catch (err: unknown) {
    tickerHelp(`the mount slipped — ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** A branch waiting on its ceremony: who may follow? */
let pendingBranch: { name: string; withKey?: boolean } | null = null;
function paintBranchChoice(): void {
  const pb = pendingBranch;
  if (!pb) return;
  sayHints.hidden = false;
  sayHints.textContent = '';
  const mk = (label: string, withKey: boolean): void => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', () => {
      pb.withKey = withKey;
      paintBranchChoice();
      tickerHelp(`and ${pb.name}'s rack — shared, seed or offer? minted with the room, never changed`, '#cdbcd9');
    });
    sayHints.appendChild(b);
  };
  if (pb.withKey === undefined) {
    mk(`⇒ ${pb.name} — everyone here may follow`, true);
    mk(`🔒 ${pb.name} — only those I bring`, false);
    return;
  }
  // Step two: the room's rack policy, minted with it and never changed
  // (owner, 2026-09-04: to change it, fork again).
  for (const pol of POLICIES) {
    const b = document.createElement('button');
    b.textContent = `${POLICY_GLYPH[pol]} ${pol} — ${POLICY_HINT[pol]}`;
    b.addEventListener('click', () => {
      pendingBranch = null;
      sayHints.hidden = true;
      sayHints.textContent = '';
      void doBranch(pb.name, pb.withKey ?? false, pol);
    });
    sayHints.appendChild(b);
  }
}

/** The three ways a room's rack meets a visitor's desk, in a few words. */
const POLICY_HINT: Record<RackPolicy, string> = {
  shared: 'one rack; every move by anyone moves everyone',
  seed: 'seats you once; then yours here, unless you follow',
  offer: 'never adopted; apply it by hand',
};
const POLICY_GLYPH: Record<RackPolicy, string> = { shared: '⇄', seed: '⚘', offer: '☞' };

/** Branch a new room off this one (VISION phase 3): provenance wound both
 *  ways — a sealed `home` in the child, an `offshoot` door here at the
 *  chosen grade. The child is left after a beat; its data rides this
 *  device until first visited. */
async function doBranch(name: string, withKey: boolean, policy: RackPolicy): Promise<void> {
  const sess = session;
  if (!sess) {
    tickerHelp('no room yet — still starting');
    return;
  }
  try {
    let relay: string | undefined;
    try {
      relay = new URLSearchParams(new URL(sess.link).hash.slice(1)).get('relay') ?? undefined;
    } catch {
      relay = undefined;
    }
    const child = await newSpool({ author: sess.device, ...(relay ? { relay } : {}) });
    // The root first: the child's rack policy and its preset — this desk as
    // it stands (UX-006). Then the way home.
    child.wind({ kind: KIND_MINT, data: { device: sess.device, who: sess.who, rack: policy, preset: snapshot(layout) } });
    child.wind({
      kind: 'spool',
      body: aliasCache || sess.spool.code,
      data: { device: sess.device, who: sess.who, link: sealLink(sess.link), role: 'home' },
    });
    const childLink = child.share();
    labelLink(child.code, name);
    sess.windSpool(name, withKey ? childLink : sealLink(childLink), 'offshoot');
    tickerHelp(`${name} branched off — rack ${policy}; its door stands in the chat${withKey ? '' : ', locked'}`, '#cdbcd9');
    renderFeed();
    void renderLinksDesk();
    void refreshLinkSpindle();
    window.setTimeout(() => {
      void child.leave().catch(() => undefined);
    }, 2500);
  } catch (err: unknown) {
    tickerHelp(`the branch failed — ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** A share caught mid-air: the grade must be CHOSEN, never defaulted. */
let pendingShare: { text: string; link: string; code: string } | null = null;
function paintShareChoice(): void {
  const ps = pendingShare;
  if (!ps) return;
  sayHints.hidden = false;
  sayHints.textContent = '';
  const words = ps.text.replace(ps.link, '').replace(/\s+/g, ' ').trim();
  const mk = (label: string, link: string): void => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', () => {
      pendingShare = null;
      sayInput.value = '';
      sayHints.hidden = true;
      sayHints.textContent = '';
      if (session) {
        session.windSpool(words, link);
        renderFeed();
      }
    });
    sayHints.appendChild(b);
  };
  mk(`⇒ ${ps.code} — with the key`, ps.link);
  mk(`🔒 ${ps.code} — just the door`, sealLink(ps.link));
}

/** A sealed reference opens on sight when the ring holds its key. */
function ringFlip(lk0: { code: string; link: string }): { code: string; link: string } {
  if (!linkHasKey(lk0.link)) {
    const ring = spoolRows.find((r) => r.code === lk0.code && r.link && linkHasKey(r.link));
    if (ring?.link) return { code: lk0.code, link: ring.link };
  }
  return lk0;
}

/** One door, drawn: the chip wears its grade. */
function tunnelChip(lk0: { code: string; link: string }): HTMLButtonElement {
  const lk = ringFlip(lk0);
  const sealed = !linkHasKey(lk.link);
  const b = document.createElement('button');
  b.className = sealed ? 'chip tunnel locked' : 'chip tunnel';
  b.textContent = sealed ? `🔒 ${lk.code}` : `⇒ ${lk.code}`;
  b.setAttribute('data-link', lk.link);
  if (sealed) b.setAttribute('data-sealed', '1');
  b.title = sealed ? 'a locked door — the key comes from a person' : 'a tunnel — through to that room';
  return b;
}

/** A note's body, with any spool link OBFUSCATED into a tunnel chip:
 *  "⇒ code", never the key-bearing URL (owner, 2026-08-31). */
function noteBodyParts(text: string): (Node | string)[] {
  const re = /https?:\/\/\S+#spool=\S+/g;
  const out: (Node | string)[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index;
    if (i > last) out.push(text.slice(last, i));
    const lk = parseSpoolLink(m[0]);
    if (lk) {
      out.push(tunnelChip(lk));
    } else {
      out.push(m[0]);
    }
    last = i + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Slash commands: the only way configuration changes (owner, 2026-08-31).
 *  Bare commands read the value onto the notice tape instead. */
function handleCommand(raw: string): void {
  const [cmd = '', ...rest] = raw.slice(1).split(/\s+/);
  const arg = rest.join(' ').trim();
  const c = cmd.toLowerCase();
  if ((c === 'name' || c === 'me') && (hasSpell('/name') || hasSpell('/me'))) {
    if (arg) {
      stampName(arg.slice(0, 24));
      tickerHelp(`you are ${deviceName()} now`, '#7ee787');
    } else {
      tickerHelp(`you: ${deviceName() || 'unnamed — /name yourself'}`);
    }
    return;
  }
  if (c === 'rack') {
    // The rack in the room (UX-006): honor system, no spell. Bare: where the
    // rack stands. `mint <policy>`: the room's root, once, first wins.
    const [sub, ...rest] = arg.split(/\s+/);
    const s2 = session;
    if (!s2) {
      tickerHelp('no room yet — still starting');
      return;
    }
    if (!sub) {
      tickerHelp(rackLineText(), '#cdbcd9');
      return;
    }
    if (sub === 'mint') {
      const pol = rest[0];
      if (!isPolicy(pol)) {
        tickerHelp('/rack mint shared | seed | offer — minted once, never changed; to change it, fork');
        return;
      }
      if (s2.mint()) {
        tickerHelp('this room is minted already — to change its rack policy, branch');
        return;
      }
      s2.windMint(pol, snapshot(layout));
      tickerHelp(`minted — rack ${pol}: ${POLICY_HINT[pol]}`, '#cdbcd9');
      return;
    }
    if (sub === 'keep' || sub === 'offer') {
      const name = rest.join(' ').trim().slice(0, 40);
      if (!name) {
        tickerHelp(`name it: /rack ${sub} <name>`);
        return;
      }
      if (sub === 'keep') {
        void keepPreset(name, snapshot(layout)).then((kept) => tickerHelp(kept ? `🗄 ${name} is in your satchel` : `🗄 that rack is in your satchel already`, '#7ee787'));
      } else {
        s2.windItem(name, { item: 'preset', rack: snapshot(layout) });
        tickerHelp(`🗄 ${name} lies in the room — anyone here may apply it or keep it`, '#cdbcd9');
        renderFeed();
      }
      return;
    }
    if (sub === 'apply') {
      const name = rest.join(' ').trim();
      const found = findPreset(name);
      if (!found) {
        tickerHelp(name ? `no rack called ${name} here or in your satchel` : '/rack apply <name> — a rack from this room or your satchel');
        return;
      }
      takeRack(found.rack);
      tickerHelp(`🗄 ${found.name} — applied${roomPolicy === 'shared' ? ' (the room follows)' : ''}`, '#cdbcd9');
      return;
    }
    if (sub === 'presets') {
      const here = roomPresets().map((p) => p.name);
      const mine = satchelPresets().map((p) => p.name);
      tickerHelp(`racks here: ${here.join(', ') || 'none'} · in your satchel: ${mine.join(', ') || 'none'}`, '#cdbcd9');
      return;
    }
    tickerHelp('/rack — where it stands · mint <shared|seed|offer> · keep <name> · offer <name> · apply <name> · presets');
    return;
  }
  if (c === 'branch' && hasSpell('/branch')) {
    if (!arg) {
      tickerHelp('name the room: /branch <name>');
      return;
    }
    pendingBranch = { name: arg.slice(0, 32) };
    paintBranchChoice();
    tickerHelp(`who may follow into ${pendingBranch.name}? the key, or only the door`, '#cdbcd9');
    return;
  }
  if (c === 'key' && hasSpell('/key')) {
    const sess = session;
    if (!sess) return;
    if (!arg) {
      tickerHelp('leave a key lying here: /key <spool name or code>');
      return;
    }
    const found = spoolRows.find((r) => r.code === arg || r.label === arg || r.code.includes(arg));
    if (!found?.link || !linkHasKey(found.link)) {
      tickerHelp(`no key to "${arg}" on your ring`);
      return;
    }
    sess.windItem(`a key to ${found.label ?? found.code}`, { item: 'key', link: found.link });
    tickerHelp(`🗝 you leave a key to ${found.label ?? found.code} lying here`, '#e0a53d');
    renderFeed();
    return;
  }
  if (c === 'scene' && hasSpell('/scene')) {
    const sess = session;
    if (!sess) return;
    if (!arg) {
      if (!narrateScene()) tickerHelp('this room has no scene — /scene <prose> [ a choice ] [ another ] gives it one');
      return;
    }
    const { body, choices } = parseSceneText(arg.slice(0, 1200));
    if (!body) {
      tickerHelp('a scene needs words — /scene <prose> [ a choice ]');
      return;
    }
    sess.windScene(body, choices);
    // The wind's own change event narrates it; this covers a quiet relay.
    watchScene();
    return;
  }
  if (c === 'hide' && hasSpell('/hide')) {
    const sess = session;
    if (!sess) return;
    // A secret may be a phrase: /hide "look at the shelves" <gift> — the
    // trigger hears the whole utterance, so a chip's words can be a key.
    const quoted = /^"([^"]+)"\s*(.*)$/.exec(arg) ?? /^forget\s+"([^"]+)"\s*$/.exec(arg);
    const [word = '', ...restParts] = quoted ? (arg.startsWith('forget') ? ['forget', `"${quoted[1] ?? ''}"`] : [quoted[1] ?? '', ...(quoted[2] ?? '').split(/\s+/)]) : arg.split(/\s+/);
    const rest = restParts.join(' ').trim();
    const live = sess.spool.entries.filter((e) => e.kind === 'trigger' && !Session.goneOf(e));
    if (word === 'forget' && rest) {
      // Crossing out a trigger retires it — the entry idiom, applied to secrets.
      const phrase = rest.replace(/^"|"$/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
      void (async () => {
        const match = await sha256Hex(`match:${phrase}`);
        const hits = live.filter((e) => (e.data as { match?: string } | undefined)?.match === match);
        for (const e of hits) sess.windGone(e);
        tickerHelp(hits.length > 0 ? `🕯 "${phrase}" is forgotten here — ${String(hits.length)} secret${hits.length === 1 ? '' : 's'} crossed out` : `nothing here answers to "${phrase}"`);
      })();
      return;
    }
    if (!word || !rest) {
      tickerHelp(`hide a secret here: /hide <word> <a /spell, a spool, or a whisper> — this room hides ${String(live.length)}; /hide forget <word> crosses one out`);
      return;
    }
    const w = word.replace(/\s+/g, ' ').trim().toLowerCase();
    void (async () => {
      let gift: Record<string, string>;
      let saidAs: string;
      if (rest.startsWith('/')) {
        if (!GRANTABLE.includes(rest)) {
          tickerHelp(`${rest} is not a spell that can be hidden`);
          return;
        }
        gift = { spell: rest };
        saidAs = `the spell ${rest}`;
      } else {
        const found = spoolRows.find((r) => r.code === rest || r.label === rest || r.code.includes(rest));
        if (found?.link && linkHasKey(found.link)) {
          gift = { link: found.link };
          saidAs = `a key to ${found.label ?? found.code}`;
        } else {
          gift = { note: rest };
          saidAs = 'a whisper';
        }
      }
      const match = await sha256Hex(`match:${w}`);
      const box = await sealGift(w, gift);
      sess.spool.wind({ kind: 'trigger', data: { device: sess.device, who: sess.who, match, box } });
      tickerHelp(`🕯 hidden — speak "${w}" here and ${saidAs} answers`, '#e0a53d');
    })();
    return;
  }
  if (c === 'mount' && hasSpell('/mount')) {
    if (!arg) {
      tickerHelp('mount a spool on a deck: /mount <spool> <a|b> — its takes become the record');
      return;
    }
    const parts = arg.split(/\s+/);
    const last = parts[parts.length - 1]?.toLowerCase();
    const which = last === 'b' ? 'b' : 'a';
    const name = (last === 'a' || last === 'b' ? parts.slice(0, -1) : parts).join(' ').trim();
    if (!name) {
      tickerHelp('name the spool: /mount <spool> <a|b>');
      return;
    }
    void mountSpool(name, which);
    return;
  }
  if (c === 'disc' && hasSpell('/disc')) {
    if (arg === '45' || arg === '33') {
      recView.fmt = arg;
      try {
        localStorage.setItem('syrup.disc.v1', arg);
      } catch {
        /* fine */
      }
      tickerHelp(arg === '45' ? 'a 45 — big hole, proud label' : 'a 33 — a slender spindle', '#cdbcd9');
    } else {
      tickerHelp(`the record is a ${recView.fmt} — /disc 45 or /disc 33 to reshape it`);
    }
    return;
  }
  if (c === 'instrument' && hasSpell('/instrument')) {
    // The summit's gift flips the same door the settings page opens.
    tickerHelp(basic ? 'the whole instrument — two turntables, a deck still warm…' : 'just the session again', '#e0a53d');
    try {
      localStorage.setItem(MODE_KEY, basic ? 'full' : 'basic');
    } catch {
      /* fine */
    }
    window.setTimeout(() => {
      location.reload();
    }, 600);
    return;
  }
  if (c === 'world' && hasSpell('/world')) {
    const i = pageNames.indexOf('world');
    if (i >= 0) goPage(i);
    else tickerHelp('the world shows on the paged face — narrow the window');
    return;
  }
  if (c === 'go' || c === 'open' || c === 'tunnel') {
    void (async () => {
      const rows = await deskLinks();
      if (!arg) {
        const names = rows
          .slice(0, 8)
          .map((r) => r.label ?? r.code)
          .join(', ');
        tickerHelp(rows.length > 0 ? `your spools: ${names} — /go <code> tunnels through` : 'no spools yet — paste a link in first');
        return;
      }
      const viaLink = parseSpoolLink(arg);
      const found = viaLink ?? rows.find((r) => r.code === arg || r.label === arg || r.code.includes(arg));
      if (!found) {
        tickerHelp(`no spool called "${arg}" here — /go alone lists them`);
        return;
      }
      if (session && found.code === session.spool.code) {
        tickerHelp('you are already here');
        return;
      }
      const link = found.link;
      if (!link) {
        tickerHelp(`${found.code} has no link on this device`);
        return;
      }
      if (!linkHasKey(link)) {
        tickerHelp(`${found.code} is a locked door — you hold no key`);
        return;
      }
      tickerHelp(`through the tunnel — ${found.code}…`, '#cdbcd9');
      window.setTimeout(() => {
        location.href = link;
        location.reload();
      }, 350);
    })();
    return;
  }
  if (c === 'spool') {
    const sess = session;
    if (!sess) {
      tickerHelp('no spool yet — still starting');
      return;
    }
    if (arg) {
      const v = arg.slice(0, 32);
      labelLink(sess.spool.code, v);
      aliasCache = v;
      aliasEl.value = v;
      paintStage();
      void renderLinksDesk();
      void refreshLinkSpindle();
      tickerHelp(`the spool wears "${v}"`, '#cdbcd9');
    } else {
      tickerHelp(`spool: ${aliasCache || sess.spool.code}`);
    }
    return;
  }
  tickerHelp(`no /${c} here — /spool, /go`);
}

function sayIt(): void {
  const text = sayInput.value.trim();
  if (!text) return;
  if (text.startsWith('/')) {
    handleCommand(text);
    sayInput.value = '';
    return;
  }
  // No URL bar in the app: a BARE pasted spool link is REMEMBERED — it
  // joins your spools, ready to open or share on. Only a tunnel in the
  // chat actually carries you through (owner, 2026-08-31).
  const lk = parseSpoolLink(text);
  if (lk && text === lk.link) {
    sayInput.value = '';
    if (session && lk.code === session.spool.code) {
      tickerHelp('that link is this room — you are already here');
      return;
    }
    rememberLink(lk.code, lk.link);
    tickerHelp(`${lk.code} joined your spools — /go ${lk.code} tunnels through`, '#cdbcd9');
    void renderLinksDesk();
    void refreshLinkSpindle();
    return;
  }
  if (awakeLevel < 2) setAwake(2);
  if (!session) return;
  // A keyed link among words is a SHARE, and the grade is a choice made
  // out loud (VISION; the loom's riff): the key, or just the door.
  if (lk && linkHasKey(lk.link)) {
    pendingShare = { text, link: lk.link, code: lk.code };
    paintShareChoice();
    tickerHelp(`how much of ${lk.code} goes along? the key opens it; the door only shows it`, '#cdbcd9');
    return;
  }
  // The four verbs, alive only where a scene is: reading is silent,
  // speaking is loud (already posted by the verb). Everything else is speech.
  const played = playVerb(text);
  if (played) {
    sayInput.value = '';
    if (played === 'loud') {
      void speakTrigger(text);
      renderFeed();
    }
    return;
  }
  void speakTrigger(text);
  session.note(text);
  sayInput.value = '';
  renderFeed();
}
sayInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    sayIt();
    paintHints();
  }
});
el<HTMLButtonElement>('say-send').addEventListener('click', () => {
  sayIt();
  paintHints();
});

// ----------------------- the console completes itself, like a terminal
// (owner, 2026-08-31). Typing a command lights the box; chips above it
// list what could come next; Tab takes the completion — the whole word
// when one fits, the longest common prefix when several do.
const BASE_COMMANDS = ['/spool', '/go', '/open', '/tunnel', '/rack'];
function commandList(): string[] {
  return [...BASE_COMMANDS, ...spells()];
}
let spoolRows: { code: string; label?: string; link?: string }[] = [];
const sayHints = el('sayhints');

interface Comp {
  items: string[];
  full: (v: string) => string;
  partial: (v: string) => string;
}
function completionsFor(text: string): Comp | null {
  if (!text.startsWith('/')) return null;
  const sp = text.indexOf(' ');
  if (sp === -1) {
    const items = commandList().filter((cc) => cc.startsWith(text.toLowerCase()));
    return { items, full: (v) => `${v} `, partial: (v) => v };
  }
  const cmd = text.slice(0, sp).toLowerCase();
  if (cmd === '/rack') {
    const rest = text.slice(sp + 1).trimStart();
    const sp2 = rest.indexOf(' ');
    if (sp2 === -1) {
      const items = ['mint', 'keep', 'offer', 'apply', 'presets'].filter((w) => w.startsWith(rest.toLowerCase()));
      return { items, full: (v) => `/rack ${v} `, partial: (v) => `/rack ${v}` };
    }
    const sub = rest.slice(0, sp2).toLowerCase();
    const a2 = rest.slice(sp2 + 1).trimStart().toLowerCase();
    if (sub === 'mint') {
      const items = POLICIES.filter((w) => w.startsWith(a2));
      return { items, full: (v) => `/rack mint ${v}`, partial: (v) => `/rack mint ${v}` };
    }
    if (sub === 'apply') {
      const names = [...new Set([...roomPresets(), ...satchelPresets()].map((p) => p.name))];
      const items = names.filter((nn) => nn.toLowerCase().startsWith(a2)).slice(0, 8);
      return { items, full: (v) => `/rack apply ${v}`, partial: (v) => `/rack apply ${v}` };
    }
    return null;
  }
  if (cmd !== '/go' && cmd !== '/open' && cmd !== '/tunnel') return null;
  const arg = text
    .slice(sp + 1)
    .trimStart()
    .toLowerCase();
  const names = spoolRows.flatMap((r) => (r.label ? [r.label, r.code] : [r.code]));
  const items = [...new Set(names)].filter((nn) => nn.toLowerCase().startsWith(arg)).slice(0, 8);
  return { items, full: (v) => `${cmd} ${v}`, partial: (v) => `${cmd} ${v}` };
}
function paintHints(): void {
  if (pendingShare || pendingBranch) return;
  const t = sayInput.value.trimStart();
  const first = t.split(/\s+/)[0]?.toLowerCase() ?? '';
  sayInput.classList.toggle('cmd', commandList().includes(first));
  const comp = completionsFor(t);
  const items = comp?.items ?? [];
  const done = comp !== null && items.length === 1 && comp.full(items[0] ?? '').trim() === t.trim();
  const show = comp !== null && items.length > 0 && !done;
  sayHints.hidden = !show;
  sayHints.textContent = '';
  if (!show || !comp) return;
  for (const it of items) {
    const b = document.createElement('button');
    b.textContent = it;
    b.addEventListener('click', () => {
      sayInput.value = comp.full(it);
      sayInput.focus();
      paintHints();
    });
    sayHints.appendChild(b);
  }
}
sayInput.addEventListener('input', () => {
  pendingShare = null;
  pendingBranch = null;
  paintHints();
});
sayInput.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const comp = completionsFor(sayInput.value.trimStart());
  if (!comp || comp.items.length === 0) return;
  e.preventDefault();
  if (comp.items.length === 1) {
    sayInput.value = comp.full(comp.items[0] ?? '');
  } else {
    let pre = comp.items[0] ?? '';
    for (const it of comp.items) {
      let i = 0;
      while (i < pre.length && i < it.length && pre[i]?.toLowerCase() === it[i]?.toLowerCase()) i += 1;
      pre = pre.slice(0, i);
    }
    sayInput.value = comp.partial(pre);
  }
  paintHints();
});

// Hold to talk: down starts the mic, up cuts what was said to a plate and
// sends it. The plate is the crate's newest item, like any other cut.
{
  const talk = el<HTMLButtonElement>('talk');
  const memoRow = el('memorow');
  const talkRow = el('talkrow');
  const memoPlayBtn = el<HTMLButtonElement>('memo-play');
  const memo = new MemoRecorder();
  let memoN = 0;
  /** What was said, waiting for the sender's word. Nothing leaves on its own. */
  let pendingMemo: { wav: Blob; frames: number; rate: number; buffer: AudioBuffer | null } | null = null;
  let memoSrc: AudioBufferSourceNode | null = null;
  const clearPending = (): void => {
    memoSrc?.stop();
    memoSrc = null;
    pendingMemo = null;
    memoRow.hidden = true;
    talkRow.hidden = false;
  };
  const start = (e: PointerEvent): void => {
    e.preventDefault();
    if (memo.recording) return;
    clearPending(); // a new word replaces the unsent one
    resume();
    void memo
      .start()
      .then(() => {
        talk.classList.add('rec');
        talk.textContent = '● talking — let go when done';
      })
      .catch(() => {
        errEl.textContent = 'no mic — allow the microphone to talk';
      });
    try {
      talk.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic */
    }
  };
  const end = (): void => {
    if (!memo.recording) return;
    talk.classList.remove('rec');
    paintPresence();
    void memo
      .stop()
      .then(async (spoken) => {
        if (!spoken) return;
        const got = await memoToWav(ctx, spoken);
        if (!got) return;
        pendingMemo = { ...got, buffer: null };
        memoPlayBtn.textContent = `play · ${fmtTime(got.frames, got.rate)}`;
        memoRow.hidden = false;
        talkRow.hidden = true;
      })
      .catch((err: unknown) => {
        errEl.textContent = err instanceof Error ? err.message : String(err);
      });
  };
  talk.addEventListener('pointerdown', start);
  talk.addEventListener('pointerup', end);
  talk.addEventListener('pointercancel', end);
  talk.addEventListener('lostpointercapture', end);
  el<HTMLButtonElement>('memo-play').addEventListener('click', () => {
    const p = pendingMemo;
    if (!p) return;
    if (memoSrc) {
      memoSrc.stop();
      memoSrc = null;
      return;
    }
    resume();
    void (async () => {
      p.buffer ??= await ctx.decodeAudioData(await p.wav.arrayBuffer());
      const src = ctx.createBufferSource();
      src.buffer = p.buffer;
      src.connect(ctx.destination);
      src.onended = () => {
        if (memoSrc === src) memoSrc = null;
      };
      src.start();
      memoSrc = src;
    })();
  });
  el<HTMLButtonElement>('memo-forget').addEventListener('click', clearPending);
  el<HTMLButtonElement>('memo-send').addEventListener('click', () => {
    const p = pendingMemo;
    if (!p) return;
    void (async () => {
      const wavBytes = await p.wav.arrayBuffer();
      const sha = await sha256(wavBytes);
      memoN += 1;
      const plate: Plate = {
        sha256: sha,
        name: `memo ${String(memoN)} · ${session?.who ?? 'here'}`,
        origin: 45,
        source: 'mine',
        device: session?.device ?? 'here',
        frames: p.frames,
        rate: p.rate,
        bytes: wavBytes.byteLength,
        createdAt: Date.now(),
        voice: true,
      };
      await putPlate(plate, p.wav);
      clearPending();
      await crate.refresh();
      cratePicker.choose(`p:${sha}`);
      sharePlate(plate);
      renderFeed();
    })().catch((err: unknown) => {
      errEl.textContent = err instanceof Error ? err.message : String(err);
    });
  });
}

function renderLink(): void {
  if (!session) {
    linkStatus.textContent = 'starting…';
    return;
  }
  const here = session.peers();
  const takes = session.incoming().length;
  linkStatus.textContent = '';
  const add = (text: string, color?: string): void => {
    const sp = document.createElement('span');
    sp.textContent = text;
    if (color) {
      sp.style.color = color;
      sp.style.fontWeight = '700';
    }
    linkStatus.appendChild(sp);
  };
  add('you: ');
  add(session.who, colorOf(session.device));
  add(` · ${session.status}`);
  if (here.length) {
    add(' · here now: ');
    here.forEach((pr, i) => {
      if (i) add(', ');
      add(pr.who, colorOf(pr.device));
    });
  }
  if (takes) add(` · ${String(takes)} from friends`);
  if (pipeline.busy) add(' · sending…');
}

const whoami = el<HTMLInputElement>('whoami');
const aliasEl = el<HTMLInputElement>('alias');
let aliasCache = '';
aliasEl.addEventListener('change', () => {
  const sess = session;
  if (!sess) return;
  const v = aliasEl.value.trim().slice(0, 32);
  labelLink(sess.spool.code, v);
  aliasCache = v;
  paintStage();
  tickerHelp(v ? `the spool wears "${v}" here` : 'alias cleared — back to the code');
  void renderLinksDesk();
  void refreshLinkSpindle();
});
whoami.addEventListener('change', () => {
  setDeviceName(whoami.value);
  whoami.value = deviceName();
  session?.hello();
  renderLink();
  paintPresence();
});
paintPresence();
holdKey(el<HTMLButtonElement>('share'), {
  help: 'hold it to copy the link — a tap only asks',
  arm: 'holding — the link is nearly yours…',
  fire: () => {
    if (!session) return;
    const link = session.link;
    void navigator.clipboard
      .writeText(link)
      .then(() => {
        linkStatus.textContent = 'copied — send it to someone';
        tickerHelp('copied — send it to someone', '#7ee787');
      })
      .catch(() => {
        prompt('the link', link);
      });
  },
});
const onSessionReady: ((s: Session) => void)[] = [];
Session.start()
  .then((s) => {
    session = s;
    for (const cb of onSessionReady) cb(s);
    // A brand-new room the new-link ceremony asked to mint: its root, first.
    if (s.fresh) {
      try {
        const raw = sessionStorage.getItem(MINT_KEY);
        if (raw) {
          sessionStorage.removeItem(MINT_KEY);
          const m = JSON.parse(raw) as { rack?: unknown; preset?: unknown };
          const preset = parseRack(m.preset, DESK_IDS);
          if (isPolicy(m.rack) && preset) {
            s.windMint(m.rack, preset);
            tickerHelp(`a fresh room, minted — rack ${m.rack}: ${POLICY_HINT[m.rack]}`, '#cdbcd9');
          }
        }
      } catch {
        /* fine */
      }
    }
    rackMem = loadRackMem(s.spool.code, DESK_IDS);
    s.onChange(() => {
      renderLink();
      watchBus();
      renderFeed();
      receiveMarks();
      incoming.sync(s);
      rebuildStape();
      noteLinkMeta();
      watchScene();
      watchRack();
    });
    watchScene();
    watchRack();
    receiveMarks();
    rebuildStape();
    // Presence: say who this device is, and hear who else is here.
    whoami.value = deviceName();
    paintPresence();
    void deskLinks().then((rows) => {
      const r = rows.find((x) => x.code === s.spool.code);
      aliasCache = r?.label ?? '';
      aliasEl.value = aliasCache;
      paintStage();
    });
    s.hello();
    paintStage();
    // The boot hello lands before the presence subscription attaches, so
    // nothing repaints the links desk with a session — do it once, here.
    void renderLinksDesk();
    s.onPresence(() => {
      renderLink();
      watchPeers();
      void renderLinksDesk();
      renderHands();
      renderLifts();
      watchFollowed();
      noteLinkMeta();
    });
    noteLinkMeta();
    renderLink();
    renderFeed();
    incoming.sync(s);
    // Cuts share themselves, but a reload mid-upload used to lose the job
    // (the queue is memory): any plate still without a URL goes back on the
    // queue now that the link is up. Idempotent — shared plates are skipped.
    void crate.refresh().then(() => {
      const code = s.spool.code;
      for (const sha of intents(code)) {
        if (s.takeOf(sha)) {
          clearIntent(code, sha);
          continue;
        }
        const plate = crate.all.find((x) => x.sha256 === sha);
        if (plate) pipeline.share(plate);
      }
    });
  })
  .catch((err: unknown) => {
    linkStatus.textContent = `no link: ${err instanceof Error ? err.message : String(err)}`;
  });

// ------------------------------------------------------------------ sources

const micBtn = el<HTMLButtonElement>('mic');
const tabBtn = el<HTMLButtonElement>('tab');
// The board (UX-007): each input's switches — record, hear, send — one
// button a pin, in a grid with a meter per row; the welded pins (in 1 is
// always heard, in 2 is never sent) are drawn solid, not as buttons.
const pinBtns = Array.from(el('dock').querySelectorAll<HTMLButtonElement>('.pt'));
const paintPins = (): void => {
  for (const b of pinBtns) b.classList.toggle('on', sources.pin(b.dataset['in'] as Input, b.dataset['to'] as Dest));
};
for (const b of pinBtns) {
  b.addEventListener('click', () => {
    resume();
    const i = b.dataset['in'] as Input;
    const d = b.dataset['to'] as Dest;
    sources.setPin(i, d, !sources.pin(i, d));
    paintPins();
  });
}
paintPins();
const boardLevels = Array.from(document.querySelectorAll<HTMLElement>('.lv[data-lv]'));
const sourceNote = el('source-note');
if (!Sources.tabPossible) {
  tabBtn.disabled = true;
  tabBtn.title = 'tab audio is desktop Chrome only';
}
micBtn.addEventListener('click', () => {
  resume();
  sources
    .setMic(!sources.micOn)
    .then(() => {
      micBtn.classList.toggle('on', sources.micOn);
      sourceNote.textContent =
        sources.micOn && sources.micRaw === false ? 'the mic came back with voice processing on — this device would not turn it off' : '';
    })
    .catch((err: unknown) => {
      errEl.textContent = err instanceof Error ? err.message : String(err);
    });
});
tabBtn.addEventListener('click', () => {
  resume();
  sources
    .setTab(!sources.tabOn)
    .then(() => tabBtn.classList.toggle('on', sources.tabOn))
    .catch((err: unknown) => {
      tabBtn.classList.remove('on');
      errEl.textContent = err instanceof Error ? err.message : String(err);
    });
});

// ------------------------------------------------------------------ the crate card
//
// One shelf, one picker: the factory records (optional — a build without the
// bank still runs), the plates cut here, and what the link brings. The chosen
// item goes on a deck by its verb or by being dragged onto the deck.

/** Put a shelf item on a deck: the record's tempo and the plate's cut speed travel with it. */
function putOn(it: CrateItem, which: 'a' | 'b'): void {
  const ui = which === 'a' ? uiA : uiB;
  void crate
    .fileOf(it)
    .then(async (f) => {
      if (!f) return;
      const r = await ui.put(f, it.kind === 'record' ? it.record.bpm : 90, it.kind === 'plate' ? it.plate.origin : 45, crateKey(it));
      if (r === 'no-deck') tickerHelp(`deck ${which.toUpperCase()} is still waking — try again in a moment`);
      else if (r === 'mid-print') tickerHelp(`deck ${which.toUpperCase()} is mid-print — let it finish first`);
    })
    .catch((err: unknown) => {
      errEl.textContent = err instanceof Error ? err.message : String(err);
    });
}

const cratePicker = new Picker<CrateItem>(el('crate'), crateKey, 'the crate is empty');
const crateCount = el('crate-count');
const cratePick = el('crate').querySelector<HTMLElement>('.pick');
cratePick?.addEventListener('dragstart', (e) => {
  const it = cratePicker.chosen;
  if (!it || it.kind === 'ghost') {
    e.preventDefault();
    return;
  }
  e.dataTransfer?.setData(PLATE_DRAG, crateKey(it));
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
  cratePick.classList.add('dragging');
});
cratePick?.addEventListener('dragend', () => cratePick.classList.remove('dragging'));
for (const [ui, which] of [
  [uiA, 'a'],
  [uiB, 'b'],
] as const) {
  ui.onShelfDrop = (key) => {
    const it = crate.list().find((i) => crateKey(i) === key);
    if (it) putOn(it, which);
  };
}

/** Which of the crate the eye is on. */
let crateFilter: 'all' | 'mine' | 'link' | 'voice' | 'records' = 'all';
for (const b of Array.from(el('crate').querySelectorAll<HTMLButtonElement>('[data-cf]'))) {
  b.addEventListener('click', () => {
    crateFilter = (b.dataset['cf'] ?? 'all') as typeof crateFilter;
    for (const o of el('crate').querySelectorAll<HTMLButtonElement>('[data-cf]')) o.classList.toggle('on', o === b);
    renderCrate();
  });
}

function crateItemShown(it: CrateItem): boolean {
  switch (crateFilter) {
    case 'all':
      return true;
    case 'records':
      return it.kind === 'record';
    case 'voice':
      return it.kind === 'plate' && it.plate.voice === true;
    case 'mine':
      return it.kind === 'plate' && it.plate.source === 'mine';
    case 'link':
      return (it.kind === 'plate' && it.plate.source === 'link') || it.kind === 'ghost';
  }
}

/** The history: the newest five of what the filter shows, each wearing its
 *  provenance — purple cut here, blue from the link, grey a bank record. */
const chistoryEl = el('chistory');

function renderHistory(items: CrateItem[]): void {
  const listEl = chistoryEl;
  listEl.textContent = '';
  const chosen = cratePicker.chosen;
  for (const it of items.slice(0, 5)) {
    const li = document.createElement('li');
    const key = crateKey(it);
    li.classList.toggle('on', chosen !== null && crateKey(chosen) === key);
    const dot = document.createElement('i');
    dot.className = 'dot';
    dot.style.background =
      it.kind === 'record'
        ? '#4a4152'
        : it.kind === 'ghost'
          ? colorOf(it.incoming.data.device)
          : colorOf(it.plate.source === 'mine' ? (session?.device ?? it.plate.device) : it.plate.device);
    const name = document.createElement('span');
    name.className = 'hname';
    name.textContent =
      it.kind === 'record' ? it.record.name : it.kind === 'plate' ? (it.plate.voice ? `voice · ${it.plate.name}` : it.plate.name) : it.incoming.data.name;
    const when = document.createElement('span');
    when.className = 'hwhen';
    when.textContent =
      it.kind === 'plate'
        ? `${it.plate.voice ? 'voice · ' : ''}${it.plate.source === 'mine' ? 'cut here' : `from ${it.plate.who ?? it.plate.device}`}`
        : it.kind === 'ghost'
          ? 'on its way'
          : 'record';
    li.append(dot, name, when);
    li.addEventListener('click', () => {
      cratePicker.choose(key);
      renderHistory(items);
    });
    listEl.appendChild(li);
  }
}

function renderCrate(): void {
  const items = crate.list().filter(crateItemShown);
  const plates = items.filter((i) => i.kind === 'plate').length;
  const ghosts = items.filter((i) => i.kind === 'ghost').length;
  crateCount.textContent = `${String(plates)} plate${plates === 1 ? '' : 's'}${ghosts ? ` · ${String(ghosts)} on the way` : ''}${crateFilter === 'all' ? '' : ` · ${crateFilter}`}`;
  renderHistory(items);
  cratePicker.set(
    items.map((it) => {
      const puts = [
        { label: 'put on A', enabled: it.kind !== 'ghost', run: () => putOn(it, 'a') },
        { label: 'put on B', enabled: it.kind !== 'ghost', run: () => putOn(it, 'b') },
      ];
      if (it.kind === 'record') {
        return {
          value: it,
          name: it.record.name,
          details: `record · ${it.record.seconds.toFixed(1)} s · ${String(it.record.bpm)} bpm`,
          verbs: puts,
        };
      }
      if (it.kind === 'plate') {
        const p = it.plate;
        const onDeck = uiA.loadedKey === `p:${p.sha256}` ? 'A' : uiB.loadedKey === `p:${p.sha256}` ? 'B' : null;
        const share = shareLabel(p.sha256) || (p.url ? 'on the link' : '');
        return {
          value: it,
          name: p.name,
          details: `${p.source === 'mine' ? 'cut here' : `from ${p.who ?? p.device}`} · ${fmtTime(p.frames, p.rate)} · ${String(p.origin)}${share ? ` · ${share}` : ''}${onDeck ? ` · on deck ${onDeck}` : ''}`,
          verbs: [
            ...puts,
            {
              label: 'export',
              run: () => {
                void crate.fileOf(it).then((f) => {
                  if (!f) return;
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(f);
                  a.download = `prometheizz ${p.name}.wav`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
                });
              },
            },
            {
              label: 'forget',
              enabled: onDeck === null,
              run: () => {
                // The delete is part of the record: if this plate rode the
                // link, say so there — struck in the feed, never unwound.
                const take = session?.takeOf(p.sha256);
                if (take) session?.windGone(take);
                void deletePlate(p.sha256).then(() => crate.refresh());
                renderFeed();
              },
            },
            {
              label: 'rename',
              enabled: onDeck === null,
              run: () => {
                const span = el('crate').querySelector<HTMLElement>('.pick');
                if (!span) return;
                span.contentEditable = 'true';
                span.focus();
                const done = (): void => {
                  span.contentEditable = 'false';
                  const name = (span.textContent ?? '').trim().slice(0, 60);
                  span.removeEventListener('blur', done);
                  if (name && name !== p.name) {
                    void updatePlate(p.sha256, { name }).then(() => crate.refresh());
                    if (p.url) session?.windRename(p.sha256, name); // a plate on the link renames everywhere
                  } else void crate.refresh();
                };
                span.addEventListener('blur', done);
                span.addEventListener('keydown', (ke) => {
                  if (ke.key === 'Enter') {
                    ke.preventDefault();
                    span.blur();
                  }
                });
              },
            },
          ],
        };
      }
      const r = it.incoming;
      const details =
        r.state === 'ghost'
          ? `from ${r.data.who ?? r.data.device} · on its way…`
          : r.state === 'fetching'
            ? `from ${r.data.who ?? r.data.device} · fetching the preview…`
            : r.state === 'preview'
              ? `from ${r.data.who ?? r.data.device} · ${fmtTime(r.data.frames, r.data.rate)} · preview · plate on its way…`
              : r.state === 'corrupt'
                ? 'the file did not match its fingerprint'
                : 'could not be fetched';
      return {
        value: it,
        name: r.data.name,
        details,
        verbs: [
          ...puts,
          {
            label: incoming.isPlaying ? 'stop' : 'preview',
            enabled: r.previewBuffer !== null,
            run: () => {
              resume();
              incoming.playPreview(r);
              renderCrate();
            },
          },
        ],
      };
    }),
  );
}
crate.onChange(renderCrate);
crate.onChange(() => {
  renderFeed();
  rebuildStape();
});
void crate.refresh();

// The link has a tempo: this page announces its bpm (debounced — a run of
// +/+/+ is one word), and when someone else's differs a chip appears by the
// tempo row — tap to match. Nothing changes your tempo but your hand.
{
  const chip = el<HTMLButtonElement>('cassette').querySelector<HTMLButtonElement>('.tempo-link');
  if (chip) {
    let windTimer = 0;
    let lastWound = 0;
    tempo.onChange((t) => {
      clearTimeout(windTimer);
      windTimer = window.setTimeout(() => {
        if (session && t.bpm !== lastWound) {
          lastWound = t.bpm;
          session.windTempo(t.bpm);
        }
      }, 1500);
    });
    const paintChip = (): void => {
      const other = session?.latestTempo() ?? null;
      const differs = other !== null && Math.abs(other.bpm - tempo.get().bpm) > 0.05;
      chip.hidden = !differs;
      if (other && differs) {
        chip.textContent = `${other.who ?? other.device}: ${String(other.bpm)} bpm — tap to match`;
        chip.onclick = () => {
          lastWound = other.bpm; // adopting is not an announcement
          tempo.set({ bpm: other.bpm });
          paintChip();
        };
      }
    };
    tempo.onChange(paintChip);
    onSessionReady.push((s) => {
      lastWound = tempo.get().bpm;
      s.onChange(paintChip);
      paintChip();
    });
  }
}

// The crate's player follows the picker's choice.
const player = new PlatePlayer(
  ctx,
  el('crate').querySelector<HTMLCanvasElement>('.pstrip') as HTMLCanvasElement,
  el('crate').querySelector<HTMLButtonElement>('.pplay') as HTMLButtonElement,
  el('crate').querySelector<HTMLButtonElement>('.pstop') as HTMLButtonElement,
  () => undefined,
);
function followChoice(): void {
  const it = cratePicker.chosen;
  if (!it) {
    void player.load(null);
    return;
  }
  void player.load({
    key: crateKey(it),
    name: it.kind === 'record' ? it.record.name : it.kind === 'plate' ? it.plate.name : it.incoming.data.name,
    audio: async () => {
      if (it.kind === 'ghost') return it.incoming.previewBuffer;
      const f = await crate.fileOf(it);
      return f ? ctx.decodeAudioData(await f.arrayBuffer()) : null;
    },
  });
}
cratePicker.onChoice = followChoice;
crate.onChange(followChoice);
void fetch('/bank/bank.json')
  .then((r) => (r.ok ? (r.json() as Promise<{ records: BankRecord[] }>) : null))
  .then((bank) => {
    if (bank) crate.setRecords(bank.records);
  })
  .catch(() => undefined);

// Deck A first: it pinned the context. Deck B's tape was made at this
// context's rate on its first run; a B tape from another rate cannot record
// and the print path says so rather than pretending.
const bootAll = (async () => {
  if (!(await claimPage())) {
    throw new Error('Prometheizz is already open in another tab — use that one, or close it and reload');
  }
  const a = await bootDeck(ctx, DECK_A, fader.a);
  uiA.attach(a);
  const b = await bootDeck(ctx, DECK_B, fader.b);
  uiB.attach(b);
  void crate.refresh().then(async () => {
    await platifyAttached(uiA).catch(() => undefined);
    await platifyAttached(uiB).catch(() => undefined);
  });
  const c = await bootDeck(ctx, DECK_C, ctx.destination);
  sources.bus.connect(c.engine.node);
  // The cassette's own playback joins the send, unpatched (SOFA.md §2: the
  // send is the mic, in 1 and the cassette playing back — never in 2).
  c.engine.node.connect(sources.send);
  cassette.attach(c);
  const l = await bootDeck(ctx, DECK_L, ctx.destination);
  listenBus.connect(l.engine.node);
  listener.attach(l);
  if (ctx.state === 'running') listener.roll();
})().catch((err: unknown) => {
  errEl.textContent = err instanceof Error ? err.message : String(err);
});

// ------------------------------------------------------------------ the stage
//
// Cards tiled like windows — a RACK (owner, 2026-09-04: "you should always
// be able to arrange your desk"). On the desk every card's header is a grip:
// drag it onto another and the zone it would land in is shown as you go;
// a LOCK on a card keeps it where it is (movement only — it still minimises
// and hides). On a phone the pages keep their swipe and nothing lifts.

const CARD_IDS = ['deck-a', 'microphone', 'cassette', 'metronome', 'crate', 'session', 'listener', 'xfade', 'links', 'tape-xfade', 'tape-links', 'tape-panels', 'deck-b'];
/** Whether headers lift: the desk in full mode. Set by paintStage. */
let arranging = false;
const cards = new Map<string, HTMLElement>(CARD_IDS.map((id) => [id, el(id)]));
const stage = el('stage');
// The dock (SOFA.md D7): the console's cards are welded to their own layer —
// they fold, they never leave, they are not on the desk's tree. The desk
// arranges the rest.
const DOCK_IDS = ['microphone', 'cassette', 'listener', 'crate'];
const DESK_IDS = CARD_IDS.filter((id) => !DOCK_IDS.includes(id));
const dockEl = el('dock');
const dockCardsEl = dockEl.querySelector<HTMLElement>('.dockcards') ?? dockEl;
const DOCK_KEY = 'syrup.dock.v1';
const dockMin = new Set<string>();
{
  let saved: { folded?: unknown; min?: unknown } = {};
  try {
    saved = JSON.parse(localStorage.getItem(DOCK_KEY) ?? '{}') as { folded?: unknown; min?: unknown };
  } catch {
    /* fine */
  }
  if (Array.isArray(saved.min)) for (const m of saved.min) if (typeof m === 'string' && DOCK_IDS.includes(m)) dockMin.add(m);
  document.body.classList.toggle('dock-folded', saved.folded === true);
  for (const id of DOCK_IDS) {
    const c = cards.get(id);
    if (!c) continue;
    c.classList.add('welded');
    c.classList.toggle('min', dockMin.has(id));
    dockCardsEl.appendChild(c);
  }
}
function saveDock(): void {
  try {
    localStorage.setItem(DOCK_KEY, JSON.stringify({ folded: document.body.classList.contains('dock-folded'), min: [...dockMin] }));
  } catch {
    /* fine */
  }
}
function foldDock(folded: boolean): void {
  document.body.classList.toggle('dock-folded', folded);
  saveDock();
}
function toggleDockMin(id: string): void {
  if (dockMin.has(id)) dockMin.delete(id);
  else dockMin.add(id);
  cards.get(id)?.classList.toggle('min', dockMin.has(id));
  saveDock();
}
el<HTMLButtonElement>('dock-fold').addEventListener('click', () => foldDock(true));
dockEl.querySelector<HTMLButtonElement>('.ds-open')?.addEventListener('click', () => foldDock(false));
dockEl.querySelector<HTMLButtonElement>('.ds-mic')?.addEventListener('click', () => el<HTMLButtonElement>('mic').click());
dockEl.querySelector<HTMLButtonElement>('.ds-rec')?.addEventListener('click', () => el<HTMLButtonElement>('rec').click());
dockEl.querySelector<HTMLButtonElement>('.ds-play')?.addEventListener('click', () => el('cassette').querySelector<HTMLButtonElement>('.play')?.click());
dockEl.querySelector<HTMLButtonElement>('.ds-stop')?.addEventListener('click', () => el('cassette').querySelector<HTMLButtonElement>('.stop')?.click());
/** The strip's lamps follow the real buttons. */
function paintDockStrip(): void {
  dockEl.querySelector('.ds-mic')?.classList.toggle('on', sources.micOn);
  dockEl.querySelector('.ds-rec')?.classList.toggle('on', el('rec').classList.contains('on'));
  dockEl.querySelector('.ds-play')?.classList.toggle('on', el('cassette').querySelector('.play')?.classList.contains('on') ?? false);
}
let layout: LayoutState = loadLayout(DESK_IDS);

// ------------------------------------------------------------------ the rack in the room (UX-006)
//
// `layout` is what the stage paints. Where a move goes — the browser's own
// desk, this device's desk in this room, or the room itself — is the room's
// minted policy (src/ui/rack.ts). `personal` is the browser's desk, which
// no minted room ever touches: leave the room and it is back.
let personal: LayoutState = layout;
let rackMem: RackMem = { ...EMPTY_MEM };
let roomPolicy: RackPolicy | null = null;
let lastSource: Source = 'personal';
let lastRackSeen: string | null = null;
let lastMintSeen: string | null = null;
let rackWatched = false;
let lastShownRack: RackPreset | null = null;
const rackLineEl = el('rackline');

/** What the room says about its rack, read off the spool and the people in it. */
function roomRack(): RoomRack {
  const s = session;
  if (!s) return { policy: null, preset: null, live: null };
  const mint = s.mint();
  const md = mint ? (mint.data as { rack?: unknown; preset?: unknown }) : null;
  const policy = md && isPolicy(md.rack) ? md.rack : null;
  const preset = md ? parseRack(md.preset, DESK_IDS) : null;
  const r = s.rack();
  const live = r ? parseRack((r.data as { rack?: unknown }).rack, DESK_IDS) : null;
  const shown: Record<string, RackPreset> = {};
  for (const pr of s.peers()) {
    const v = pr.rack ? parseRack(pr.rack, DESK_IDS) : null;
    if (v) shown[pr.device] = v;
  }
  return { policy, preset, live, shown };
}

function whoOf(device: string): string {
  return session?.peers().find((p) => p.device === device)?.who ?? device;
}

/** The cards in page order, as paintStage shows them. */
function shownOrder(): string[] {
  return leaves(layout.tree).filter((id) => (basic ? id === 'session' : !layout.hidden.includes(id) && !(narrow.matches && (id === 'links' || id.startsWith('tape-')))));
}

/** Tell the room what this desk shows (seed / offer / unminted: a person
 *  may follow it); once per change, so presence is not churned. */
function presenceRack(): void {
  const s = session;
  if (!s) return;
  if (roomPolicy === 'shared') {
    if (lastShownRack !== null) {
      lastShownRack = null;
      s.setRackPresence(null);
    }
    return;
  }
  const snap = snapshot(layout);
  if (sameRack(snap, lastShownRack)) return;
  lastShownRack = snap;
  s.setRackPresence(snap);
}

/** The desk the room gives this device, painted if it differs. */
function applyRoom(): void {
  const s = session;
  if (!s) return;
  const room = roomRack();
  roomPolicy = room.policy;
  const r = resolve(room, rackMem, personal);
  if (r.mem !== rackMem) {
    rackMem = r.mem;
    saveRackMem(s.spool.code, rackMem);
  }
  lastSource = r.source;
  const same = sameRack(snapshot(r.layout), snapshot(layout)) && r.layout.locked.join('|') === layout.locked.join('|');
  if (!same) {
    // On a phone the page you were on stays the page you are on.
    const cur = narrow.matches ? (shownOrder()[page] ?? null) : null;
    layout = r.layout;
    paintStage();
    if (cur) {
      const i = shownOrder().indexOf(cur);
      if (i >= 0 && i !== page) goPage(i);
    }
  }
  presenceRack();
  paintRackLine();
}

/** A move on this desk, routed by the room's policy. Every layout change goes through here. */
function commitLayout(): void {
  const s = session;
  const fx = onMove(roomPolicy, layout);
  if (fx.personal || !s) {
    personal = layout;
    saveLayout(layout);
  }
  if (fx.memory && s) {
    rackMem = { ...rackMem, local: layout };
    saveRackMem(s.spool.code, rackMem);
  }
  if (fx.hello && s) presenceRack();
  if (fx.wind && s) lastRackSeen = s.windRack(fx.wind).id;
  paintStage();
  paintRackLine();
}

/** The room's rack or its mint changed: bus it if someone else moved it, then re-resolve. */
function watchRack(): void {
  const s = session;
  if (!s) return;
  const mint = s.mint();
  const r = s.rack();
  const mid = mint?.id ?? null;
  const rid = r?.id ?? null;
  if (rackWatched && mid === lastMintSeen && rid === lastRackSeen) return;
  const firstLook = !rackWatched;
  rackWatched = true;
  const rackChanged = rid !== lastRackSeen;
  lastMintSeen = mid;
  lastRackSeen = rid;
  if (!firstLook && rackChanged && r) {
    const d = r.data as { device?: string; who?: string };
    const fresh = Date.now() - r.createdAt < 60000;
    if (d.device !== s.device && fresh) {
      const md = mint ? (mint.data as { rack?: unknown }) : null;
      const pol = md && isPolicy(md.rack) ? md.rack : null;
      busSay(pol === 'shared' ? `${d.who ?? 'someone'} moved the room's rack` : `${d.who ?? 'someone'} moved the room's rack — apply it from a module menu`, colorOf(d.device ?? ''));
    }
  }
  applyRoom();
}

/** Someone this device follows showed a new desk (seed): re-resolve. */
function watchFollowed(): void {
  if (roomPolicy === 'seed' && rackMem.follow && rackMem.follow !== 'room') applyRoom();
}

/** Where the rack stands, in a line. */
function rackLineText(): string {
  const s = session;
  if (!s) return 'rack: no room yet';
  const mint = s.mint();
  const r = s.rack();
  const by = (e: Entry | null): string => (e ? ((e.data as { who?: string }).who ?? 'someone') : '');
  const moved = r ? ` · last moved by ${by(r)}` : '';
  if (!mint) return `rack: not minted — your own desk${r ? moved : ''}`;
  const minted = `minted by ${by(mint)}`;
  switch (roomPolicy ?? 'offer') {
    case 'shared':
      return `rack: shared — everyone follows · ${minted}${moved}`;
    case 'seed': {
      const f = rackMem.follow === 'room' ? 'following the room' : rackMem.follow ? `following ${whoOf(rackMem.follow)}` : 'yours here';
      return `rack: seed · ${f} · ${minted}${moved}`;
    }
    default:
      return `rack: offer · ${minted}${moved}`;
  }
}

function paintRackLine(): void {
  rackLineEl.textContent = session ? rackLineText() : '';
  rackLineEl.hidden = basic || !session;
}

/** Back where it started, by policy: the personal desk; this device's desk
 *  in the room (seed); or the room's rack as minted (shared — it winds). */
function resetDesk(): void {
  const s = session;
  const room = roomRack();
  if (roomPolicy === 'shared' && s) {
    if (room.preset) lastRackSeen = s.windRack(room.preset).id;
    applyRoom();
    return;
  }
  if (roomPolicy === 'seed' && s) {
    layout = room.preset ? applyRack(room.preset, layout) : { ...defaultLayout(DESK_IDS), locked: layout.locked };
    commitLayout();
    return;
  }
  resetLayout();
  layout = loadLayout(DESK_IDS);
  personal = layout;
  paintStage();
  paintRackLine();
}

function setFollow(f: RackMem['follow']): void {
  const s = session;
  if (!s) return;
  rackMem = { ...rackMem, follow: f };
  saveRackMem(s.spool.code, rackMem);
  applyRoom();
}

/** A rack offered (the room's, or a person's) taken onto this desk by hand. */
function takeRack(p: RackPreset): void {
  layout = applyRack(p, layout);
  commitLayout();
}

/** The rack submenu of every module menu: the room's policy, by hand. */
function rackMenuItems(): MenuItem[] {
  const s = session;
  if (!s) return [{ kind: 'action', label: 'no room yet', disabled: () => true, run: () => undefined }];
  const room = roomRack();
  const items: MenuItem[] = [];
  const peers = s.peers();
  const roomRackValue = room.live ?? room.preset;
  const mintItems = (): MenuItem[] =>
    POLICIES.map((pol) => ({ kind: 'action', label: `mint this room — ${pol}`, hint: `${POLICY_HINT[pol]}; this desk is its preset`, run: () => handleCommand(`/rack mint ${pol}`) }));
  const applyPeers = (): MenuItem[] => peers.filter((pr) => pr.rack).map((pr) => ({ kind: 'action', label: `apply ${pr.who}'s rack`, run: () => takeRack(parseRack(pr.rack, DESK_IDS) ?? snapshot(layout)) }));
  switch (room.policy) {
    case null:
      items.push({ kind: 'action', label: "apply the room's rack", hint: 'someone left one here', disabled: () => !roomRackValue, run: () => roomRackValue && takeRack(roomRackValue) });
      items.push(...applyPeers(), { kind: 'sep' }, ...mintItems());
      break;
    case 'offer':
      items.push({ kind: 'action', label: "apply the room's rack", hint: room.live ? 'as last moved' : 'as minted', disabled: () => !roomRackValue, run: () => roomRackValue && takeRack(roomRackValue) });
      items.push(...applyPeers());
      break;
    case 'seed':
      items.push({ kind: 'action', label: 'follow the room', hint: 'its rack, as it moves', checked: () => rackMem.follow === 'room', run: () => setFollow(rackMem.follow === 'room' ? null : 'room') });
      for (const pr of peers) items.push({ kind: 'action', label: `follow ${pr.who}`, hint: pr.rack ? 'their desk, as it moves' : 'their desk, once it shows', checked: () => rackMem.follow === pr.device, run: () => setFollow(rackMem.follow === pr.device ? null : pr.device) });
      items.push({ kind: 'sep' });
      items.push({ kind: 'action', label: "make mine the room's rack", hint: 'winds this desk for the room', run: () => { lastRackSeen = s.windRack(snapshot(layout)).id; applyRoom(); } });
      items.push({ kind: 'action', label: 'back to the preset', hint: 'as minted, here only', disabled: () => !room.preset, run: () => resetDesk() });
      break;
    case 'shared':
      items.push({ kind: 'action', label: 'put it back as minted', hint: 'winds the preset for everyone', disabled: () => !room.preset, run: () => resetDesk() });
      items.push({ kind: 'action', label: "the room's rack — everyone follows", disabled: () => true, run: () => undefined });
      break;
  }
  // Presets as things: keep this rack, offer it to the room, and the ones kept.
  items.push({ kind: 'sep' });
  const ask = (prefix: string): void => {
    sayInput.value = prefix;
    sayInput.focus();
    sayInput.dispatchEvent(new Event('input'));
  };
  items.push({ kind: 'action', label: 'keep this rack as…', hint: 'in your satchel, by name', run: () => ask('/rack keep ') });
  items.push({ kind: 'action', label: 'offer this rack to the room…', hint: 'lies in the chat for anyone to apply or keep', run: () => ask('/rack offer ') });
  const kept = satchelPresets();
  if (kept.length > 0) {
    items.push({
      kind: 'sub',
      label: 'your presets',
      hint: `${String(kept.length)} in the satchel`,
      items: () =>
        kept.flatMap((p): MenuItem[] => [
          { kind: 'action', label: `apply ${p.name}`, run: () => takeRack(p.rack) },
          { kind: 'action', label: `a fresh room from ${p.name}…`, hint: 'minted with its policy, this preset its rack', run: () => newRoomCeremony(innerWidth / 2 - 100, 80, p.rack, p.name) },
        ]),
    });
  }
  return items;
}

// ---- presets as things (UX-006f): a rack kept in the satchel or offered to a room.

/** A preset item, parsed to this build's cards, or null for any other item. */
function presetOf(e: Entry): { name: string; rack: RackPreset; entry: Entry } | null {
  const d = e.data as { item?: unknown; rack?: unknown };
  if (d.item !== 'preset') return null;
  const rack = parseRack(d.rack, DESK_IDS);
  return rack ? { name: e.body || 'a rack', rack, entry: e } : null;
}

/** Racks offered in this room, newest first. */
function roomPresets(): { name: string; rack: RackPreset; entry: Entry }[] {
  const s = session;
  if (!s) return [];
  return s
    .items()
    .map(presetOf)
    .filter((p): p is { name: string; rack: RackPreset; entry: Entry } => p !== null)
    .reverse();
}

/** Racks kept in the satchel (when it is open), newest first. */
function satchelPresets(): { name: string; rack: RackPreset; entry: Entry }[] {
  const st = satchel;
  if (!st) return [];
  return st.entries
    .filter((e) => e.kind === 'item' && !Session.goneOf(e))
    .map(presetOf)
    .filter((p): p is { name: string; rack: RackPreset; entry: Entry } => p !== null)
    .reverse();
}

/** Keep a rack in the satchel; false when the same rack is there already. */
async function keepPreset(name: string, rack: RackPreset): Promise<boolean> {
  const st = await openSatchel(true);
  if (!st) return false;
  if (satchelPresets().some((p) => sameRack(p.rack, rack))) return false;
  st.wind({ kind: 'item', body: name, data: { item: 'preset', rack } });
  return true;
}

/** A rack by name: this room first, then the satchel; exact, then by prefix. */
function findPreset(name: string): { name: string; rack: RackPreset } | null {
  const all = [...roomPresets(), ...satchelPresets()];
  const n = name.trim().toLowerCase();
  if (!n) return null;
  return all.find((p) => p.name.toLowerCase() === n) ?? all.find((p) => p.name.toLowerCase().startsWith(n)) ?? null;
}

/** `✋ who` on a card someone else is lifting — a soft lock, display only. */
function renderLifts(): void {
  const peers = session?.peers() ?? [];
  for (const [id, card] of cards) {
    const span = card.querySelector<HTMLElement>(':scope > header .lifting-by');
    if (!span) continue;
    const hand = peers.find((pr) => pr.lifting === id);
    span.hidden = !hand;
    if (hand) {
      span.textContent = `✋ ${hand.who}`;
      span.style.color = colorOf(hand.device);
    }
  }
}
const CARD_NAMES: Record<string, string> = {
  'deck-a': 'deck A',
  'deck-b': 'deck B',
  microphone: 'mic',
  cassette: 'cassette',
  metronome: 'metronome',
  crate: 'crate',
  session: 'session',
  listener: 'listener',
  xfade: 'crossfader',
  links: 'links',
  'tape-xfade': 'fader tape',
  'tape-links': 'links tape',
  'tape-panels': 'panels tape',
};

let page = 0;
let landedOnSession = false;
const main = document.querySelector<HTMLElement>('main') ?? document.body;
const footer = document.querySelector<HTMLElement>('main > footer') ?? document.createElement('footer');

function paintStage(): void {
  // The instrument is loot (CAMPAIGN C3): holding /instrument brings the
  // mode key back to the settings page. The other doors (?mode=full, the
  // toggle in full mode) stay — a tier is never deleted.
  document.body.classList.toggle('instrument', hasSpell('/instrument'));
  // On a phone the links keep their footer page; the links card is a desk thing.
  const shown = leaves(layout.tree).filter((id) =>
    basic ? id === 'session' : !layout.hidden.includes(id) && !(narrow.matches && (id === 'links' || id.startsWith('tape-'))),
  );
  // Hidden cards leave the tree; a tree with nothing in it shows nothing.
  let tree = layout.tree;
  for (const id of layout.hidden) {
    const t = removeFromTree(tree, id);
    if (t) tree = t;
  }
  document.body.classList.toggle('paged', narrow.matches);
  arranging = !basic && !narrow.matches;
  document.body.classList.toggle('arranging', arranging);
  if (narrow.matches) {
    // Pages: the cards in the tree's order, one per page, a bar to move.
    stage.textContent = '';
    const strip = document.createElement('div');
    strip.className = 'pages';
    for (const id of shown) {
      const c = cards.get(id);
      if (c) strip.appendChild(c);
    }
    // The world (a learned page) slips in before the footer.
    if (basic && hasSpell('/world')) strip.appendChild(worldEl);
    // The footer (the link, the notes) is the last page on a phone: it is
    // not a card anyone arranges.
    strip.appendChild(footer);
    stage.appendChild(strip);
    const names = [
      ...shown.map((id) => (id === 'session' ? sessionPageName() : (CARD_NAMES[id] ?? id))),
      ...(basic && hasSpell('/world') ? ['world'] : []),
      basic ? 'spool' : 'links',
    ];
    pageNames = names;
    // The phone lands on the session: the chat is the front door (owner,
    // 2026-08-31). Once — after that, the page is wherever you left it.
    if (!landedOnSession) {
      landedOnSession = true;
      const si = shown.indexOf('session');
      if (si >= 0) page = si;
    }
    page = Math.min(page, names.length - 1);
    snapStrip();
  } else {
    if (footer.parentElement !== main) main.appendChild(footer);
    if (shown.length > 0) renderLayout(stage, tree, cards);
    else stage.textContent = '';
  }
  paintPagehead();
  seatLinksDesk(shown.includes('links') && !narrow.matches);
  seatTapes(shown);
  seatConsole(basic && narrow.matches);
  renderWorld();
  for (const [id, card] of cards) {
    if (DOCK_IDS.includes(id)) continue;
    card.classList.toggle('min', layout.minimised.includes(id));
    card.classList.toggle('locked', layout.locked.includes(id));
    const lock = card.querySelector<HTMLButtonElement>(':scope > header .cardctl .lock');
    if (lock) {
      const on = layout.locked.includes(id);
      lock.textContent = on ? '🔒' : '🔓';
      lock.title = on ? 'locked in place — tap to let it move' : 'lock it in place (it still minimises and hides)';
      lock.classList.toggle('on', on);
    }
    if (layout.hidden.includes(id)) card.remove();
  }
  const list = el('hiddenlist');
  list.textContent = '';
  for (const id of layout.hidden) {
    const b = document.createElement('button');
    b.textContent = `show ${CARD_NAMES[id] ?? id}`;
    b.addEventListener('click', () => {
      layout.hidden = layout.hidden.filter((h) => h !== id);
      if (!leaves(layout.tree).includes(id)) layout.tree = move(layout.tree, id, leaves(layout.tree)[0] ?? id, 'right');
      commitLayout();
    });
    list.appendChild(b);
  }
}
function removeFromTree(tree: LayoutState['tree'], id: string): LayoutState['tree'] | null {
  // `remove` from the layout module, but the tree must keep every id for the
  // saved state — so hidden cards stay in `layout.tree` and are only left out
  // of what is painted.
  const strip = (n: LayoutState['tree']): LayoutState['tree'] | null => {
    if (n.kind === 'card') return n.id === id ? null : n;
    const children = n.children.map(strip).filter((c): c is LayoutState['tree'] => c !== null);
    if (children.length === 0) return null;
    if (children.length === 1 && !n.rack) return children[0] ?? null;
    return { ...n, children };
  };
  return strip(tree);
}

/** Put the strip on the current page at a WHOLE pixel — a fractional
 *  translate lets the neighbouring page bleed a sliver into view. */
function snapStrip(): void {
  const strip = stage.querySelector<HTMLElement>('.pages');
  if (strip) strip.style.transform = `translateX(${String(-Math.round(page * stage.clientWidth))}px)`;
}
window.addEventListener('resize', snapStrip);

function goPage(i: number): void {
  // The pages CLAMP at their ends (owner, 2026-08-31: the loop was too
  // much and janky — charter 50, reversed same day).
  const strip = stage.querySelector<HTMLElement>('.pages');
  const n = strip?.children.length ?? 1;
  page = Math.max(0, Math.min(n - 1, i));
  snapStrip();
  paintPagehead();
}

// ------------------------------------------------------------------ the ticker
//
// The session's output bar is a tickler (src/ui/tickler.ts) with one feed:
// everything the bar knows, rolling on a loop, grabbable like tape.
// Two voices, two tapes (owner, 2026-08-31): the TAPE's context rolls up
// top, above the timeline it describes; PRESENCE — who you are, who is
// here — keeps the bottom ticker to itself.
const tapeTickler = new Tickler(el<HTMLCanvasElement>('tapeticker'));
tapeTickler.feed('tape', () => {
  const segs: TickSeg[] = [];
  if (outbarStatusEl.textContent) segs.push({ text: outbarStatusEl.textContent });
  if (feedCount.textContent) segs.push({ text: ` · ${feedCount.textContent}` });
  for (const n of Array.from(outbarNoteEl.childNodes)) {
    const text = n.textContent ?? '';
    if (!text) continue;
    segs.push({ text: ` ${text}`, color: n instanceof HTMLElement && n.style.color ? n.style.color : '#e0a53d' });
  }
  return segs;
});

const sessionTickler = new Tickler(el<HTMLCanvasElement>('ticker'));
sessionTickler.feed('presence', () => {
  if (!session) return [{ text: 'starting…' }];
  const segs: TickSeg[] = [{ text: 'you: ' }, { text: session.who, color: colorOf(session.device) }, { text: ` · ${session.status}` }];
  for (const pr of session.peers()) {
    segs.push({ text: ' · here: ' });
    segs.push({ text: pr.who, color: colorOf(pr.device) });
  }
  return segs;
});

// Double-tap a tickler's words to GO there: a page on the phone, the card
// scrolled to on the desk.
const linksHome = linksDesk.parentElement;
const linksAnchor = linksDesk.nextSibling;
function seatLinksDesk(inCard: boolean): void {
  // The card may be off the stage (hidden cards leave the DOM) — reach it
  // through the cards map, never by document lookup.
  const slot = cards.get('links')?.querySelector<HTMLElement>('.linkshome') ?? null;
  if (inCard && slot && linksDesk.parentElement !== slot) {
    slot.appendChild(linksDesk);
    linksDesk.hidden = false;
    void renderLinksDesk();
  } else if (!inCard && linksHome && linksDesk.parentElement !== linksHome) {
    linksHome.insertBefore(linksDesk, linksAnchor);
    linksDesk.hidden = !linksToggle.classList.contains('on');
  }
}

// The tapes can leave the bar for the grid: a seated tape's canvas is
// ADOPTED into its card and fills the space the column gives it; hidden
// again, it returns to the bar in canonical order.
const spindleBarEl = el('spindles');
const TAPE_CANVASES: [string, HTMLCanvasElement][] = [
  ['tape-xfade', el<HTMLCanvasElement>('xfspindle')],
  ['tape-links', el<HTMLCanvasElement>('linkspindle')],
  ['tape-panels', el<HTMLCanvasElement>('panelspindle')],
];
function seatTapes(shown: string[]): void {
  for (const [id, cv] of TAPE_CANVASES) {
    const slot = cards.get(id)?.querySelector<HTMLElement>('.tapeslot');
    if (!narrow.matches && shown.includes(id)) {
      if (slot && cv.parentElement !== slot) slot.appendChild(cv);
    } else if (cv.parentElement !== spindleBarEl) {
      spindleBarEl.appendChild(cv);
    }
  }
  // Canonical order among whatever stayed on the bar.
  for (const [, cv] of TAPE_CANVASES) if (cv.parentElement === spindleBarEl) spindleBarEl.appendChild(cv);
}

// The world screen: a LAZY tree — this room, the doors wound into it (at
// their grades), and the key ring. Nothing is opened to draw it; a door
// beyond one hop stays unknown until walked (the loom priced why).
const worldEl = el('worldview');
// The world card's children, resolved ONCE through the held parent:
// getElementById only finds ATTACHED nodes, and this card detaches (full
// mode; basic before paintStage re-seats it after /world is learned). The
// el()-in-a-render-path bug class, retired for the whole world family.
const worldSub = <T extends HTMLElement>(sel: string): T => {
  const e = worldEl.querySelector<T>(sel);
  if (e === null) throw new Error(`missing ${sel} in #worldview`);
  return e;
};
const doorlistEl = worldSub<HTMLOListElement>('#doorlist');
const wvDiscEl = worldSub<HTMLButtonElement>('#wv-disc');
const wvLanesEl = worldSub<HTMLButtonElement>('#wv-lanes');
function renderWorld(): void {
  // The world is a basic-mode page: on the desk its elements are DETACHED
  // (renderLayout clears the stage), and a lookup would throw mid-chain —
  // which once broke cutDeck's share on full mode. Basic only, ever.
  if (!basic || !hasSpell('/world')) return;
  const m = tapestryModel();
  if (m) {
    if (lastTapestry?.code !== m.code) recView.positions = loadConstellation(m.code);
    lastTapestry = m;
    recView.setModel(m);
    lanesView.setModel(m);
  }
  const ol = doorlistEl;
  ol.textContent = '';
  const row = (prefix: string, label: string, chip?: HTMLElement): void => {
    const li = document.createElement('li');
    const pre = document.createElement('span');
    pre.className = 'wpre';
    pre.textContent = prefix;
    li.append(pre, label);
    if (chip) li.appendChild(chip);
    ol.appendChild(li);
  };
  row('● ', aliasCache || session?.spool.code || 'this room');
  const doors: { label: string; lk: { code: string; link: string } }[] = [];
  if (session) {
    for (const e of session.feed()) {
      if (Session.goneOf(e)) continue;
      if (e.kind === 'spool') {
        const dd = e.data as { link?: string } | undefined;
        const lk = dd?.link ? parseSpoolLink(dd.link) : null;
        if (lk) doors.push({ label: e.body || lk.code, lk });
      } else if (e.kind === 'note') {
        const lk = parseSpoolLink(e.body);
        if (lk) doors.push({ label: '', lk });
      }
    }
  }
  for (const dr of doors) row('├─ ', dr.label ? `${dr.label} ` : '', tunnelChip(dr.lk));
  if (doors.length === 0) row('├─ ', 'no doors in this room yet — share one into the chat');
  row('○ ', 'the key ring');
  for (const r of spoolRows) {
    if (r.code === session?.spool.code) continue;
    const lk = r.link ? parseSpoolLink(r.link) : null;
    if (lk) row('├─ ', r.label ? `${r.label} ` : '', tunnelChip(lk));
    else row('├─ ', r.label ?? r.code);
  }
}
// ---------------- the Tapestry: one model, two projections (VISION).
const tapestryCanvas = worldSub<HTMLCanvasElement>('#tapestry');
const recView = new RecordView(tapestryCanvas);
try {
  recView.fmt = localStorage.getItem('syrup.disc.v1') === '33' ? '33' : '45';
} catch {
  /* fine */
}
const lanesView = new LanesView(tapestryCanvas);
let worldViewName: 'disc' | 'lanes' = ((): 'disc' | 'lanes' => {
  try {
    return localStorage.getItem('syrup.worldview.v1') === 'lanes' ? 'lanes' : 'disc';
  } catch {
    return 'disc';
  }
})();
let lastTapestry: TapestryModel | null = null;
function activeView(): TapestryView {
  return worldViewName === 'lanes' ? lanesView : recView;
}
function paintWorldToggle(): void {
  wvDiscEl.classList.toggle('on', worldViewName === 'disc');
  wvLanesEl.classList.toggle('on', worldViewName === 'lanes');
  recView.active = worldViewName === 'disc';
  lanesView.active = worldViewName === 'lanes';
}
for (const [btn, name] of [
  [wvDiscEl, 'disc'],
  [wvLanesEl, 'lanes'],
] as const) {
  btn.addEventListener('click', () => {
    worldViewName = name;
    try {
      localStorage.setItem('syrup.worldview.v1', name);
    } catch {
      /* fine */
    }
    paintWorldToggle();
  });
}
paintWorldToggle();
const walkThrough = (t: WalkTarget): void => {
  if (t.sealed) {
    tickerHelp('that door is locked — the key comes from a person');
    return;
  }
  tickerHelp('through the tunnel…', '#cdbcd9');
  location.href = t.link;
  location.reload();
};
recView.onWalk = walkThrough;
lanesView.onWalk = walkThrough;

// The zoom's look-inside: briefly open a held room (memory-only, no
// registry writes), bead its groove, and leave (the loom's v2 unroll).
const peekCache = new Map<string, PeekModel | null>();
recView.peek = async (link) => {
  const lk = parseSpoolLink(link);
  if (!lk) return null;
  const hit = peekCache.get(lk.code);
  if (hit !== undefined) return hit;
  try {
    const sp = await openSpool(link, { author: deviceName() || 'a visitor', persist: false });
    const started = Date.now();
    let lastN = -1;
    while (Date.now() - started < 8000) {
      const n = sp.entries.length;
      if (n === lastN && Date.now() - started > 2500) break;
      lastN = n;
      await new Promise((r) => setTimeout(r, 700));
    }
    const shown = sp.entries.filter((e) => e.kind === 'take' || e.kind === 'note' || e.kind === 'spool' || e.kind === 'item');
    let pt0 = Number.POSITIVE_INFINITY;
    const pspurs: TapestryModel['spurs'] = [];
    for (const e of shown) {
      pt0 = Math.min(pt0, e.createdAt);
      if (e.kind === 'spool') {
        const d = e.data as { link?: string; role?: string } | undefined;
        const lk0 = d?.link ? parseSpoolLink(d.link) : null;
        if (lk0) {
          const flk = ringFlip(lk0);
          pspurs.push({ at: e.createdAt, code: flk.code, label: e.body || flk.code, link: flk.link, sealed: !linkHasKey(flk.link), dir: d?.role === 'home' ? 'home' : 'child' });
        }
      }
    }
    if (!Number.isFinite(pt0)) pt0 = Date.now() - 60000;
    const pm: PeekModel = {
      t0: pt0,
      spurs: pspurs,
      beads: shown.map((e) => {
        const dd = e.data as { device?: string; frames?: number; rate?: number } | undefined;
        return {
          at: e.createdAt,
          kind: e.kind === 'take' ? ('take' as const) : e.kind === 'spool' ? ('door' as const) : e.kind === 'item' ? ('glint' as const) : ('tick' as const),
          dur: e.kind === 'take' && dd?.frames && dd.rate ? (dd.frames / dd.rate) * 1000 : undefined,
          color: colorOf(dd?.device ?? '?'),
        };
      }),
    };
    void sp.leave().catch(() => undefined);
    peekCache.set(lk.code, pm);
    return pm;
  } catch {
    peekCache.set(lk.code, null);
    return null;
  }
};

// The constellation: where the hand puts the nodes, remembered per room.
const CONSTELLATION_KEY = 'syrup.constellation.v1';
function loadConstellation(code: string): Record<string, { ux: number; uy: number }> {
  try {
    const all = JSON.parse(localStorage.getItem(CONSTELLATION_KEY) ?? '{}') as Record<string, Record<string, { ux: number; uy: number }>>;
    return all[code] ?? {};
  } catch {
    return {};
  }
}
recView.onArrange = (positions) => {
  const code = lastTapestry?.code;
  if (!code) return;
  try {
    const all = JSON.parse(localStorage.getItem(CONSTELLATION_KEY) ?? '{}') as Record<string, unknown>;
    all[code] = positions;
    localStorage.setItem(CONSTELLATION_KEY, JSON.stringify(all));
  } catch {
    /* fine */
  }
};

function tapestryModel(): TapestryModel | null {
  const sess = session;
  if (!sess) return null;
  const beads: TapestryModel['beads'] = [];
  const spurs: TapestryModel['spurs'] = [];
  let t0 = Number.POSITIVE_INFINITY;
  for (const e of sess.feed()) {
    const d = e.data as { device?: string; link?: string; role?: string; frames?: number; rate?: number } | undefined;
    const gone = Session.goneOf(e) !== null;
    const color = colorOf(d?.device ?? '?');
    const at = e.createdAt;
    t0 = Math.min(t0, at);
    if (e.kind === 'take') {
      const dur = d?.frames && d.rate ? (d.frames / d.rate) * 1000 : 2000;
      beads.push({ at, kind: 'take', dur, color, gone });
    } else if (e.kind === 'spool') {
      beads.push({ at, kind: 'door', color, gone });
      const lk0 = d?.link ? parseSpoolLink(d.link) : null;
      if (lk0 && !gone) {
        const lk = ringFlip(lk0);
        spurs.push({ at, code: lk.code, label: e.body || lk.code, link: lk.link, sealed: !linkHasKey(lk.link), dir: d?.role === 'home' ? 'home' : 'child' });
      }
    } else if (e.kind === 'item') {
      beads.push({ at, kind: 'glint', color, gone });
    } else {
      beads.push({ at, kind: 'tick', color, gone });
    }
  }
  const t1 = Date.now();
  if (!Number.isFinite(t0)) t0 = t1 - 60000;
  return { t0, t1, room: aliasCache || sess.spool.code, code: sess.spool.code, beads, spurs };
}

doorlistEl.addEventListener('click', (e) => {
  const tun = (e.target as HTMLElement).closest('.tunnel');
  if (!(tun instanceof HTMLElement)) return;
  if (tun.getAttribute('data-sealed')) {
    tickerHelp('that door is locked — the key comes from a person');
    return;
  }
  const link = tun.getAttribute('data-link');
  if (link) {
    tickerHelp('through the tunnel…', '#cdbcd9');
    location.href = link;
    location.reload();
  }
});

// ---------------- the bus: the room's happenings, out loud. A public
// tape above the console's private one — joins, leavings, doings roll by
// and clear themselves after a quiet spell.
const busTape = new NoticeTape(el<HTMLCanvasElement>('bustape'), 40);
let busGen = 0;
function busSay(text: string, color = '#8a7a96'): void {
  busTape.say(text, color);
  const g = (busGen += 1);
  window.setTimeout(() => {
    if (busGen === g) busTape.clear();
  }, 12000);
}
let busSeen: Set<string> | null = null;
function watchBus(): void {
  const sess = session;
  if (!sess) return;
  const entries = sess.feed();
  if (busSeen === null) {
    busSeen = new Set(entries.map((e) => e.id));
    return;
  }
  for (const e of entries) {
    if (busSeen.has(e.id)) continue;
    busSeen.add(e.id);
    const d = e.data as { device?: string; who?: string } | undefined;
    if (d?.device === sess.device) continue;
    const who = d?.who ?? d?.device ?? 'someone';
    const color = colorOf(d?.device ?? '?');
    if (e.kind === 'note') busSay(`${who}: ${e.body.slice(0, 32)}${e.body.length > 32 ? '…' : ''}`, color);
    else if (e.kind === 'take') busSay(`◉ ${who} sent a voice`, color);
    else if (e.kind === 'spool') busSay(`${who} opened a door — ${e.body || 'somewhere'}`, color);
  }
}
let busPeers = new Map<string, string>();
function watchPeers(): void {
  const sess = session;
  if (!sess) return;
  // The unnamed are not yet announced — the gate keeps them silent
  // anyway, and their arrival lands when their name does.
  const now = new Map(sess.peers().filter((pr) => pr.who !== pr.device).map((pr) => [pr.device, pr.who]));
  for (const [dev, who] of now) if (!busPeers.has(dev)) busSay(`${who} is here`, colorOf(dev));
  for (const [dev, who] of busPeers) if (!now.has(dev)) busSay(`${who} left`, colorOf(dev));
  busPeers = now;
}

// The terminal (the chat: say, talk, the pending memo, the presence bar) follows
// the person in basic: it docks under the stage and stands on every page.
const consoleEl = el('console');
function seatConsole(dock: boolean): void {
  const home = cards.get('session');
  if (dock) {
    if (consoleEl.parentElement !== main) main.appendChild(consoleEl);
  } else if (home && consoleEl.parentElement !== home) {
    home.appendChild(consoleEl);
  }
}

function goToCard(id: string): void {
  if (DOCK_IDS.includes(id)) {
    foldDock(false);
    cards.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  if (narrow.matches) {
    // The links live on the footer page here, and the page list never
    // carries a links card — mirror paintStage's roster exactly.
    if (id === 'links') {
      goPage(pageNames.length - 1);
      return;
    }
    const shown = leaves(layout.tree).filter((cid) => (basic ? cid === 'session' : !layout.hidden.includes(cid) && cid !== 'links'));
    const i = shown.indexOf(id);
    if (i >= 0) goPage(i);
    return;
  }
  cards.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// The GLOBAL tickler: the clock, both decks and the link, each a feed with
// its own slice of tape, at the foot of the whole instrument.
const gtickler = new Tickler(el<HTMLCanvasElement>('gtickler'), 20);
gtickler.feed('clock', () => [{ text: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), color: '#e8dcef' }], 9);
gtickler.feed('deck-a', () => [{ text: 'A ', color: '#a05ad6', go: () => goToCard('deck-a') }, { text: uiA.tickerText, go: () => goToCard('deck-a') }], 34);
gtickler.feed('deck-b', () => [{ text: 'B ', color: '#5bd1ff', go: () => goToCard('deck-b') }, { text: uiB.tickerText, go: () => goToCard('deck-b') }], 34);
gtickler.feed('link', () => {
  const go = (): void => goPage(pageNames.length - 1);
  if (!session) return [{ text: 'no link yet' }];
  const segs: TickSeg[] = [{ text: session.spool.code.split('-').slice(0, 2).join(' '), color: '#e8dcef', go }];
  const here = session.peers();
  for (const pr of here) segs.push({ text: ' · ' }, { text: pr.who, color: colorOf(pr.device) });
  if (pipeline.busy) segs.push({ text: ' · sending…', color: '#e0a53d' });
  return segs;
}, 40);

// The TAPE DECK's tickler: the cassette, the listener and the tempo.
if (basic) {
  gtickler.remove('deck-a');
  gtickler.remove('deck-b');
}

// The notice tape: the spool page's console output. Notices roll in from
// the right, loop while current, and fast-forward off for good when the
// next one lands. Double-tap opens the configuration history.
const noticeTape = new NoticeTape(el<HTMLCanvasElement>('noticetape'));
noticeTape.onExpand = () => {
  const ol = el('noticelog');
  ol.hidden = !ol.hidden;
  paintNoticeLog();
};
tickerHelp('the spool desk — /spool, /go; hold a key to fire it', '#8a7a96');

// The fine print rolls instead of sitting: what this release actually is.
const fineTickler = new Tickler(el<HTMLCanvasElement>('finetickler'), 14);
fineTickler.feed('fine', () => [
  { text: 'say it or send it — the room hears words and voice' },
  { text: '  ·  ', color: '#4a4152' },
  { text: 'a take lives in a private store; the link is the only key' },
  { text: '  ·  ', color: '#4a4152' },
  { text: 'everything stays on this device until you burn it' },
]);

const ttickler = new Tickler(el<HTMLCanvasElement>('ttickler'), 18);
ttickler.feed('tape', () => [{ text: 'C ', color: '#e0a53d', go: () => goToCard('cassette') }, { text: cassette.tickerText, go: () => goToCard('cassette') }], 40);
ttickler.feed('tempo', () => [{ text: `${String(tempo.get().bpm)} bpm · ${String(tempo.get().meter.beats)}/${String(tempo.get().meter.unit)}`, go: () => goToCard('cassette') }], 14);
ttickler.feed('metronome', () => [{ text: 'M ', color: '#a05ad6', go: () => goToCard('metronome') }, { text: metronome.tickerText, go: () => goToCard('metronome') }], 16);
ttickler.feed('listener', () => [{ text: 'L ', color: '#e5533d', go: () => goToCard('listener') }, { text: listenerTickerText(), go: () => goToCard('listener') }], 30);

// ------------------------- the spindles: non-looping tapes with a playhead
// (owner, 2026-08-31). The crossfader rides the first: A on one end, B on
// the other, 0 at the centre where the playhead lives. The second carries
// the desk's links; the third every panel, lit or dim — double-tap a dim
// one and the grid makes room for it.
const spXf = new Spindle(el<HTMLCanvasElement>('xfspindle'), {
  get: () => fader.state.position,
  set: (v) => {
    fader.set(v);
    faderEl.value = String(Math.round(v * 1000));
  },
  ends: ['A', 'B'],
  endColors: ['#a05ad6', '#5bd1ff'],
});

const spLinks = new Spindle(el<HTMLCanvasElement>('linkspindle'));
let linkSegs: TickSeg[] = [{ text: 'links…' }];
async function refreshLinkSpindle(): Promise<void> {
  // The registry keeps fragment-only links (#spool=…); everything above it
  // wants a whole URL — absolutise once, here.
  const rows = (await deskLinks())
    .filter((r) => r.code !== satchelCode())
    .map((r) => (r.link?.startsWith('#') ? { ...r, link: `${location.origin}${location.pathname}${r.link}` } : r));
  spoolRows = rows;
  const cur = session?.spool.code;
  linkSegs =
    rows.length === 0
      ? [{ text: 'no links yet', go: () => goToCard('links') }]
      : rows.slice(0, 12).flatMap((r, i) => [
          ...(i > 0 ? [{ text: ' · ', color: '#4a4152' }] : []),
          {
            text: r.label ?? r.code,
            color: r.code === cur ? '#a05ad6' : undefined,
            go:
              r.code === cur
                ? () => goToCard('session')
                : () => {
                    if (r.link) {
                      location.href = r.link;
                      location.reload();
                    }
                  },
          },
        ]);
}
void refreshLinkSpindle();
setInterval(() => void refreshLinkSpindle(), 10000);
spLinks.list(() => linkSegs);

const spPanels = new Spindle(el<HTMLCanvasElement>('panelspindle'));
spPanels.list(() =>
  CARD_IDS.flatMap((id, i) => {
    const name = id === 'deck-a' ? 'A' : id === 'deck-b' ? 'B' : (CARD_NAMES[id] ?? id);
    const active = DOCK_IDS.includes(id) || !layout.hidden.includes(id);
    return [
      ...(i > 0 ? [{ text: '·', color: '#39323f' }] : []),
      {
        text: name,
        color: active ? '#cdbcd9' : '#544a5e',
        go: (): void => {
          if (layout.hidden.includes(id)) {
            layout.hidden = layout.hidden.filter((h) => h !== id);
            if (!leaves(layout.tree).includes(id)) layout.tree = move(layout.tree, id, leaves(layout.tree)[0] ?? id, 'right');
            commitLayout();
          }
          goToCard(id);
        },
      },
    ];
  }),
);

function listenerTickerText(): string {
  return cards.get('listener')?.querySelector('.status')?.textContent ?? '';
}

// The page keeps clear of the bar by measurement, not by constants: the
// stack grows a bar when trouble shows, and the padding follows.
{
  const bar = el('ticklerbar');
  const setH = (): void => {
    document.documentElement.style.setProperty('--ticklerbar-h', `${String(Math.ceil(bar.getBoundingClientRect().height))}px`);
  };
  new ResizeObserver(setH).observe(bar);
  setH();
}

// The TROUBLE tickler: the last few errors, timestamped, rolling — hidden
// while there is nothing to confess.
const errLog: { at: string; text: string }[] = [];
const eticklerEl = el<HTMLCanvasElement>('etickler');
const etickler = new Tickler(eticklerEl, 16);
etickler.feed('errors', () => {
  eticklerEl.hidden = errLog.length === 0;
  return errLog.flatMap((er): TickSeg[] => [
    { text: `${er.at} `, color: '#4a4152' },
    { text: er.text, color: '#e5533d' },
    { text: '   ' },
  ]);
});
function logTrouble(text: string): void {
  const t = text.trim();
  if (!t) return;
  if (errLog[errLog.length - 1]?.text === t) return;
  errLog.push({ at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), text: t.slice(0, 120) });
  if (errLog.length > 4) errLog.shift();
}
new MutationObserver(() => logTrouble(errEl.textContent ?? '')).observe(errEl, { childList: true, characterData: true, subtree: true });
window.addEventListener('error', (e) => logTrouble(e.message));
window.addEventListener('unhandledrejection', (e) => logTrouble(String((e as PromiseRejectionEvent).reason ?? 'a promise failed')));

/** The session page wears the spool's own name — "amber ember", not
 *  "session" — so the front door says WHICH room this is. */
function sessionPageName(): string {
  if (aliasCache) return aliasCache;
  const code = session?.spool.code;
  if (!code) return 'session';
  return code.split('-').slice(0, 2).join(' ');
}

/** The page header: where you are, with a step either way. */
let pageNames: string[] = [];
function paintPagehead(): void {
  const ph = el('pagehead');
  ph.hidden = !narrow.matches;
  const name = ph.querySelector('.ph-name');
  if (name) name.textContent = pageNames[page] ?? '';
}
el('pagehead').querySelector('.ph-prev')?.addEventListener('click', () => goPage(page - 1));
el('pagehead').querySelector('.ph-next')?.addEventListener('click', () => goPage(page + 1));
narrowQuery.addEventListener('change', paintStage);

// A swipe anywhere that is not an instrument turns the page (owner: the
// bottom bar is a stretch on a narrow screen). Anything interactive — a
// button, a slider, a canvas, a draggable pick — keeps its hand: no page
// swipe starts there. Mostly-horizontal and past 60px means a page.
{
  let x0: number | null = null;
  let y0 = 0;
  stage.addEventListener('pointerdown', (e) => {
    if (!narrow.matches || arranging) return;
    const t = e.target as HTMLElement;
    if (t.closest('button, input, select, textarea, canvas, [draggable="true"], .zroom')) return;
    x0 = e.clientX;
    y0 = e.clientY;
  });
  stage.addEventListener('pointermove', (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    const dy = e.clientY - y0;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) {
      const step = dx < 0 ? 1 : -1;
      x0 = null;
      goPage(page + step);
    }
  });
  const swipeDone = (): void => {
    x0 = null;
  };
  stage.addEventListener('pointerup', swipeDone);
  stage.addEventListener('pointercancel', swipeDone);
}

// A swipe on a card's header turns the page (on a phone, when not arranging).
for (const card of cards.values()) {
  const header = card.querySelector<HTMLElement>(':scope > header');
  if (!header) continue;
  let x0: number | null = null;
  header.addEventListener('pointerdown', (e) => {
    if (!narrow.matches || arranging) return;
    x0 = e.clientX;
  });
  header.addEventListener('pointerup', (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 60) goPage(page + (dx < 0 ? 1 : -1));
  });
}

// Each card's header grows a grip, a menu bar and its controls. The bar
// (UX-003) is the same shape on every module: `module` (the card's place on
// the rack) and, where the face has rows, `settings` — the rows read as
// menus, driving the same buttons, so the faces stay as they are.
const menuBars = new Map<string, MenuBar>();
for (const [id, card] of cards) {
  const header = card.querySelector(':scope > header');
  if (!header) continue;
  const grip = document.createElement('span');
  grip.className = 'grip';
  grip.textContent = '⋮⋮';
  header.prepend(grip);
  const moduleMenu = (): MenuItem[] => {
    const order = leaves(layout.tree).filter((l) => !layout.hidden.includes(l));
    const i = order.indexOf(id);
    const prev = i > 0 ? order[i - 1] : undefined;
    const next = i >= 0 && i < order.length - 1 ? order[i + 1] : undefined;
    const locked = layout.locked.includes(id);
    const welded = DOCK_IDS.includes(id);
    const shift = (target: string | undefined, zone: Zone): void => {
      if (!target || locked) return;
      layout.tree = move(layout.tree, id, target, zone);
      commitLayout();
    };
    return [
      {
        kind: 'action',
        label: welded ? 'welded to the console' : locked ? 'locked in place' : 'lock in place',
        hint: welded ? 'the console is yours and always here; its things never leave it' : 'movement only — it still minimises and hides',
        checked: () => layout.locked.includes(id),
        disabled: () => welded,
        run: () => {
          layout.locked = layout.locked.includes(id) ? layout.locked.filter((l) => l !== id) : [...layout.locked, id];
          commitLayout();
        },
      },
      {
        kind: 'action',
        label: 'minimised',
        hint: 'just the header',
        checked: () => (welded ? dockMin.has(id) : layout.minimised.includes(id)),
        run: () => {
          if (welded) {
            toggleDockMin(id);
            return;
          }
          layout.minimised = layout.minimised.includes(id) ? layout.minimised.filter((m) => m !== id) : [...layout.minimised, id];
          commitLayout();
        },
      },
      {
        kind: 'action',
        label: 'hide',
        hint: welded ? 'the console never hides — fold it instead' : 'the footer and the panels tape bring it back',
        disabled: () => welded,
        run: () => {
          if (!layout.hidden.includes(id)) layout.hidden = [...layout.hidden, id];
          commitLayout();
        },
      },
      { kind: 'sep' },
      { kind: 'action', label: `move before ${prev ? (CARD_NAMES[prev] ?? prev) : '—'}`, disabled: () => !prev || locked || narrow.matches, run: () => shift(prev, 'left') },
      { kind: 'action', label: `move after ${next ? (CARD_NAMES[next] ?? next) : '—'}`, disabled: () => !next || locked || narrow.matches, run: () => shift(next, 'right') },
      { kind: 'action', label: `stack above ${prev ? (CARD_NAMES[prev] ?? prev) : '—'}`, disabled: () => !prev || locked || narrow.matches, run: () => shift(prev, 'top') },
      { kind: 'action', label: `stack below ${next ? (CARD_NAMES[next] ?? next) : '—'}`, disabled: () => !next || locked || narrow.matches, run: () => shift(next, 'bottom') },
      { kind: 'sep' },
      {
        kind: 'action',
        label: 'reset the desk',
        hint: roomPolicy === 'shared' ? 'the rack as minted, for everyone' : roomPolicy === 'seed' ? "the room's preset, here" : 'every card back where it started, unlocked',
        run: () => resetDesk(),
      },
      { kind: 'sep' },
      { kind: 'sub', label: 'rack', hint: rackLineText(), items: rackMenuItems },
    ];
  };
  const menus = [{ id: 'module', label: 'module', items: moduleMenu }];
  if (card.querySelector('.row[data-role]')) menus.push({ id: 'settings', label: 'settings', items: () => rowsMenu(card) });
  const h2 = header.querySelector(':scope > h2');
  menuBars.set(id, new MenuBar(header as HTMLElement, menus, h2 ? h2.nextSibling : null));
  const lift = document.createElement('span');
  lift.className = 'lifting-by';
  lift.hidden = true;
  header.appendChild(lift);
  // Right-click / long-press on the header: the module menu, at the pointer.
  onContext(header as HTMLElement, () => (arranging || narrow.matches ? moduleMenu() : null));
  const ctl = document.createElement('span');
  ctl.className = 'cardctl';
  const mk = (label: string, title: string, fn: () => void): void => {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = title;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      fn();
    });
    ctl.appendChild(b);
  };
  const welded = DOCK_IDS.includes(id);
  mk('🔓', 'lock it in place', () => {
    layout.locked = layout.locked.includes(id) ? layout.locked.filter((l) => l !== id) : [...layout.locked, id];
    commitLayout();
  });
  const lockBtn = ctl.lastElementChild;
  if (lockBtn) lockBtn.classList.add('lock');
  mk('▾', 'minimise to the header', () => {
    if (welded) {
      toggleDockMin(id);
      return;
    }
    layout.minimised = layout.minimised.includes(id) ? layout.minimised.filter((m) => m !== id) : [...layout.minimised, id];
    commitLayout();
  });
  const minBtn = ctl.lastElementChild;
  if (minBtn) minBtn.classList.add('min');
  mk('×', 'hide (the footer brings it back)', () => {
    if (welded) return;
    if (!layout.hidden.includes(id)) layout.hidden = [...layout.hidden, id];
    commitLayout();
  });
  const hideBtn = ctl.lastElementChild;
  if (hideBtn) hideBtn.classList.add('hide');
  header.appendChild(ctl);
}

const modeBtn = el<HTMLButtonElement>('mode-toggle');
modeBtn.textContent = basic ? 'the whole instrument' : 'just the session';
modeBtn.title = basic ? 'decks, tapes, the whole desk' : 'back to the plain session app';
modeBtn.addEventListener('click', () => {
  try {
    localStorage.setItem(MODE_KEY, basic ? 'full' : 'basic');
  } catch {
    /* fine */
  }
  location.reload();
});
if (basic) {
  // The links desk is not behind a toggle here — it IS the second page.
  linksToggle.classList.add('on');
  linksDesk.hidden = false;
  void renderLinksDesk();
}

el<HTMLButtonElement>('layout-reset').addEventListener('click', () => resetDesk());

// The drag: a card's header, on the desk; a locked card does not lift, and
// nothing lands ON a locked card (that would move it) — beside it is fine.
const hint = el('drop-hint');
const ghost = el('ghost');
let lifting: { id: string; pointerId: number } | null = null;
let over: { id: string; zone: Zone } | null = null;

function cardAt(x: number, y: number): HTMLElement | null {
  for (const e of document.elementsFromPoint(x, y)) {
    const c = (e as HTMLElement).closest?.('.card') as HTMLElement | null;
    if (c && cards.has(c.id) && !DOCK_IDS.includes(c.id) && c.id !== lifting?.id) return c;
  }
  return null;
}

for (const [id, card] of cards) {
  const header = card.querySelector<HTMLElement>(':scope > header');
  if (!header) continue;
  header.addEventListener('pointerdown', (e) => {
    if (!arranging || DOCK_IDS.includes(id) || layout.locked.includes(id) || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    lifting = { id, pointerId: e.pointerId };
    session?.setLifting(id);
    card.classList.add('lifting');
    ghost.textContent = CARD_NAMES[id] ?? id;
    ghost.style.display = 'block';
    try {
      header.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic */
    }
  });
  header.addEventListener('pointermove', (e) => {
    if (!lifting || lifting.id !== id) return;
    ghost.style.left = `${String(e.clientX + 12)}px`;
    ghost.style.top = `${String(e.clientY + 12)}px`;
    const target = cardAt(e.clientX, e.clientY);
    if (!target) {
      over = null;
      hint.style.display = 'none';
      return;
    }
    const r = target.getBoundingClientRect();
    const zone = zoneAt(r, e.clientX, e.clientY);
    if (zone === 'swap' && layout.locked.includes(target.id)) {
      over = null;
      hint.style.display = 'none';
      return;
    }
    over = { id: target.id, zone };
    const box =
      zone === 'left'
        ? [r.left, r.top, r.width / 2, r.height]
        : zone === 'right'
          ? [r.left + r.width / 2, r.top, r.width / 2, r.height]
          : zone === 'top'
            ? [r.left, r.top, r.width, r.height / 2]
            : zone === 'bottom'
              ? [r.left, r.top + r.height / 2, r.width, r.height / 2]
              : [r.left, r.top, r.width, r.height];
    hint.style.display = 'block';
    hint.style.left = `${String(box[0])}px`;
    hint.style.top = `${String(box[1])}px`;
    hint.style.width = `${String(box[2])}px`;
    hint.style.height = `${String(box[3])}px`;
  });
  const drop = (): void => {
    if (!lifting || lifting.id !== id) return;
    session?.setLifting(null);
    card.classList.remove('lifting');
    ghost.style.display = 'none';
    hint.style.display = 'none';
    if (over) {
      layout.tree = move(layout.tree, id, over.id, over.zone);
      commitLayout();
    }
    lifting = null;
    over = null;
  };
  header.addEventListener('pointerup', drop);
  header.addEventListener('pointercancel', drop);
}

paintStage();

// The slinky is each deck's own (owner, 2026-08-30): a look, per deck, off
// by default — see DeckUI. `?slinky=0.5` still sets both, for a quick look.
const params = new URLSearchParams(location.search);
function setSlinky(v: number): void {
  uiA.setSlinky(v);
  uiB.setSlinky(v);
}
if (params.has('slinky')) setSlinky(Number(params.get('slinky')));

// A plate still going up dies with the page: ask before leaving, the same
// way a recording take does.
window.addEventListener('beforeunload', (e) => {
  if (pipeline.busy) e.preventDefault();
});

// The platform's deck guards the page with a "leave site?" prompt while a
// take is open — right for a cassette take, wrong for the listener, which is
// always recording: every navigation would prompt. The listener's material
// is on disk as it rolls and its open take is recovered at the next boot, so
// when the only open take is the listener's, the prompt is swallowed here
// (a capture listener, registered before the deck's, stops it reaching the
// deck's handler). A cassette take in progress still prompts.
addEventListener(
  'beforeunload',
  (e) => {
    if (!cassette.deck?.status().recording && !pipeline.busy) e.stopImmediatePropagation();
  },
  { capture: true },
);

// Leaving the page releases both tapes (see `releaseDeck`) — including
// going INTO the back/forward cache, so a bfcache restore would revive a
// page whose decks are dead. Reload instead: the boot path puts everything
// back (the platform's own hosts do the same since T-036).
addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
addEventListener('pagehide', () => {
  for (const d of [uiA.deck, uiB.deck, cassette.deck, listener.deck]) if (d) releaseDeck(d);
});

/** The board's meters: each input before its pins, the cassette playing back, the send. */
function paintBoard(): void {
  for (const m of boardLevels) {
    const which = m.dataset['lv'];
    const p =
      which === 'send' ? sources.sendPeak() : which === 'cassette' ? (cassette.deck?.status().outPeak ?? 0) : which === 'mic' || which === 'in1' || which === 'in2' ? sources.peak(which) : 0;
    const bar = m.firstElementChild as HTMLElement | null;
    if (bar) bar.style.width = `${String(Math.min(100, Math.round(p * 100)))}%`;
    m.classList.toggle('hot', p > 0.98);
  }
  paintDockStrip();
}

// ------------------------------------------------------------------ frame loop

function frame(nowMs: number): void {
  uiA.frame(nowMs);
  uiB.frame(nowMs);
  cassette.frame();
  metronome.frame();
  listener.frame();
  paintBoard();
  player.frame();
  stape.frame();
  paintStapeRow();
  sessionTickler.frame(nowMs);
  tapeTickler.frame(nowMs);
  feedLoopsFrame(nowMs);
  gtickler.frame(nowMs);
  ttickler.frame(nowMs);
  spXf.frame(nowMs);
  spLinks.frame(nowMs);
  spPanels.frame(nowMs);
  noticeTape.frame(nowMs);
  fineTickler.frame(nowMs);
  busTape.frame(nowMs);
  if (basic && hasSpell('/world')) activeView().frame(nowMs);
  etickler.frame(nowMs);
  if (stape.soloId !== lastSolo || stape.dir !== lastStapeDir) {
    lastSolo = stape.soloId;
    lastStapeDir = stape.dir;
    renderFeed();
  }
  drawStape();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// rAF stops in a hidden tab, and the decks' take tracking rides on tick():
// a take that ends while the tab is hidden must still close and commit.
setInterval(() => {
  for (const d of [uiA.deck, uiB.deck, cassette.deck, listener.deck]) d?.tick();
}, 250);

// The acceptance harness's hand (tests/browser): the live objects, read-only by
// convention. Never a product surface.
declare global {
  interface Window {
    __syrup?: {
      ctx: AudioContext;
      decks: () => { a: DeckController | null; b: DeckController | null };
      platters: { a: Platter; b: Platter };
      fader: Crossfader;
      cassette: Cassette;
      listener: Listener;
      sources: Sources;
      slinky: (v: number) => void;
      session: () => Session | null;
      player: PlatePlayer;
      stage: { paged: (force: boolean | null) => void; page: () => number; go: (i: number) => void };
      stape: () => SessionTape;
      spindles: { xf: Spindle; links: Spindle; panels: Spindle };
      settingsHelp: () => string;
      noticeLog: () => string[];
      busText: () => string;
      tapestry: () => { view: string; beads: number; spurs: number };
      tapestryHits: () => { x: number; y: number; code: string; sealed: boolean }[];
      tapestryFocus: () => { code: string; state: string; beads: number; walkAt: { x: number; y: number } | null; centerAt: { x: number; y: number } | null } | null;
      tapestryFrame: () => { center: string; backAt: { x: number; y: number } | null };
      tapestryDisc: () => { fmt: string; r0Err: number; r1Err: number };
      /** A card's menu bar: `menus.get('deck-a').show('settings')`. */
      menus: Map<string, MenuBar>;
      /** The rack in the room: policy, where the desk came from, the page order, the room memory. */
      rack: () => { policy: string | null; minted: boolean; source: string; order: string[]; follow: string | null; visited: boolean; line: string };
      presets: () => { room: string[]; satchel: string[] };
      metronome: () => { on: boolean; following: boolean; bar: number; beat: number; phase: number; bpm: number; speed: number };
      /** One UI frame, for a harness whose rAF is paused. */
      frame: (nowMs: number) => void;
      pipeline: SharePipeline;
      incoming: Incoming;
      crate: Crate;
      booted: Promise<void>;
    };
  }
}
void openSatchel(false);

window.__syrup = {
  ctx,
  decks: () => ({ a: uiA.deck, b: uiB.deck }),
  platters: { a: uiA.platter, b: uiB.platter },
  fader,
  cassette,
  listener,
  sources,
  slinky: setSlinky,
  session: () => session,
  player,
  frame: (nowMs) => {
    uiA.frame(nowMs);
    uiB.frame(nowMs);
    cassette.frame(nowMs);
    metronome.frame();
    stape.frame();
    drawStape();
    paintStapeRow();
    sessionTickler.frame(nowMs);
    tapeTickler.frame(nowMs);
    feedLoopsFrame(nowMs);
    gtickler.frame(nowMs);
    ttickler.frame(nowMs);
    spXf.frame(nowMs);
    spLinks.frame(nowMs);
    spPanels.frame(nowMs);
    noticeTape.frame(nowMs);
    fineTickler.frame(nowMs);
    busTape.frame(nowMs);
    if (basic && hasSpell('/world')) activeView().frame(nowMs);
    etickler.frame(nowMs);
  },
  stape: () => stape,
  spindles: { xf: spXf, links: spLinks, panels: spPanels },
  settingsHelp: () => noticeTape.text,
  noticeLog: () => noticeLog.map((n) => n.text),
  busText: () => busTape.text,
  tapestry: () => ({ view: worldViewName, beads: lastTapestry?.beads.length ?? 0, spurs: lastTapestry?.spurs.length ?? 0 }),
  tapestryHits: () => activeView().walkPoints(),
  tapestryFocus: () => recView.focusInfo(),
  tapestryFrame: () => recView.frameInfo(),
  tapestryDisc: () => recView.discProbe(),
  menus: menuBars,
  rack: () => ({ policy: roomPolicy, minted: !!session?.mint(), source: lastSource, order: shownOrder(), follow: rackMem.follow, visited: rackMem.visited, line: rackLineText() }),
  presets: () => ({ room: roomPresets().map((p) => p.name), satchel: satchelPresets().map((p) => p.name) }),
  metronome: () => ({ on: metronome.on, following: metronome.following, ...metronome.position(), bpm: metronome.metro.clock.rateAt(performance.now() / 1000) * 60, speed: metronome.metro.speedAt(performance.now() / 1000) }),
  stage: {
    paged: (force) => {
      forcePaged = force;
      paintStage();
    },
    page: () => page,
    go: goPage,
  },
  pipeline,
  incoming,
  crate,
  booted: bootAll,
};
