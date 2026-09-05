// The session: one spool, one link. Local-first and end-to-end encrypted by
// the spools SDK — the key rides in the link's fragment and never reaches a
// server; the relay sees sizes and timing, never content. A friend who opens
// the link holds their own complete copy and gets the takes as they upload.
//
// Reserved kinds (README): `take` — a take's metadata plus its preview
// pointer; `take:wav` — the full file, a child of its take, arriving later;
// `note` — a shout-out. Pointers are URL + sha256, never bytes.
import type { RackPolicy, RackPreset } from '../ui/rack';
import { newSpool, openSpool, type Entry, type Spool } from 'spools';

export interface Pointer {
  url: string;
  sha256: string;
  bytes: number;
}

export interface TakeData {
  /** Which device wound it — takes from this device are not "incoming". */
  device: string;
  /** What that device calls itself, at the moment of the cut. */
  who?: string;
  name: string;
  frames: number;
  rate: number;
  /** rpm the plate was cut at. */
  origin?: number;
  /** The plate's identity: sha256 of the full file, known from the first entry. */
  sha256?: string;
  preview: Pointer;
  previewRate: number;
  /** The record's tape: up to four kept loops, frames from the start. */
  loops?: ({ in: number; out: number } | null)[];
  /** Spoken, not cut from tape. */
  voice?: boolean;
}

export interface WavData {
  device: string;
  wav: Pointer;
}

export const KIND_TAKE = 'take';
export const KIND_WAV = 'take:wav';
export const KIND_NOTE = 'note';
export const KIND_TEMPO = 'tempo';
export const KIND_GONE = 'take:gone';
export const KIND_MARKS = 'marks';
export const KIND_RENAME = 'rename';
/** The loom's spools-of-spools convention: a spool wound onto a spool. */
export const KIND_SPOOL = 'spool';
/** A thing lying in the room — a key, someday more (VISION: the satchel). */
export const KIND_ITEM = 'item';
/** The room's prose and its offered choices (ADVENTURE §5): never in the
 *  feed, spoken only through narration and chips. */
export const KIND_SCENE = 'scene';
/** The room's root (UX-006): its rack policy and the rack as minted. Written
 *  once; the first by the spool's order wins; never crossed out. */
export const KIND_MINT = 'mint';
/** The room's live rack: the newest not crossed out is the one (the scene's idiom). */
export const KIND_RACK = 'rack';

/** One tappable utterance: touching the chip SAYS `say` (ADVENTURE §3). */
export interface Choice {
  say: string;
  label?: string;
}

export interface MarksData {
  device: string;
  who?: string;
  sha256: string;
  loops: ({ in: number; out: number } | null)[];
}

export interface TempoAnnounce {
  device: string;
  who?: string;
  bpm: number;
}

const NAME_KEY = 'syrup.name';

/** What this device calls itself; the id when nothing is set. */
export function deviceName(): string {
  try {
    return (localStorage.getItem(NAME_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function setDeviceName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name.trim().slice(0, 24));
  } catch {
    /* fine */
  }
}

/** A person on the link right now. */
export interface Peer {
  device: string;
  who: string;
  /** The plate whose tape their hands are on, if any (sha256). */
  editing?: string | null;
  /** The card their hand is lifting on the rack, if any. */
  lifting?: string | null;
  /** The rack their desk shows (seed / offer rooms), for anyone following them. */
  rack?: RackPreset | null;
}

/** A stable id for this browser: the author of what it winds. */
export function deviceId(): string {
  const k = 'syrup.device';
  try {
    const v = localStorage.getItem(k);
    if (v) return v;
    const id = crypto.randomUUID().slice(0, 8);
    localStorage.setItem(k, id);
    return id;
  } catch {
    return 'anon';
  }
}

export class Session {
  readonly spool: Spool;
  readonly device = deviceId();

  private constructor(spool: Spool) {
    this.spool = spool;
  }

  /** Open the link in the URL, or start a fresh spool and put its link there. */
  static async start(): Promise<Session> {
    const hash = location.hash;
    let spool: Spool;
    let fresh = false;
    if (hash.includes('spool=')) {
      spool = await openSpool(location.href, { author: deviceId() });
    } else {
      spool = await newSpool({ author: deviceId() });
      history.replaceState(null, '', spool.share());
      fresh = true;
    }
    const s = new Session(spool);
    s.fresh = fresh;
    return s;
  }

  /** True when this session minted the spool (a brand-new room). */
  fresh = false;
  private lifting: string | null = null;
  private liftTimer: ReturnType<typeof setTimeout> | null = null;
  private shownRack: RackPreset | null = null;

  // ---- the rack (UX-006): the room's root and its live arrangement.

  /** The room's mint — the first by the spool's order, so a race converges. */
  mint(): Entry | null {
    for (const e of this.spool.entries) if (e.kind === KIND_MINT) return e;
    return null;
  }

  /** Mint the room: its policy and its rack as it stands. Refused if minted. */
  windMint(policy: RackPolicy, preset: RackPreset): Entry | null {
    if (this.mint()) return null;
    return this.spool.wind({ kind: KIND_MINT, data: { device: this.device, who: this.who, rack: policy, preset } });
  }

  /** The live rack: the newest not crossed out. */
  rack(): Entry | null {
    for (let i = this.spool.entries.length - 1; i >= 0; i -= 1) {
      const e = this.spool.entries[i];
      if (e?.kind === KIND_RACK && !Session.goneOf(e)) return e;
    }
    return null;
  }

  /** The newest rack a device wound, crossed out or not (a followed person's
   *  rack is crossed out by whoever moves next; gone-ness cannot filter here). */
  rackBy(device: string): Entry | null {
    for (let i = this.spool.entries.length - 1; i >= 0; i -= 1) {
      const e = this.spool.entries[i];
      if (e?.kind === KIND_RACK && (e.data as { device?: string }).device === device) return e;
    }
    return null;
  }

  /** Move the room's rack: every live rack is crossed out (two movers at once
   *  would otherwise leave a stray), then the new one is wound. */
  windRack(preset: RackPreset): Entry {
    for (const e of this.spool.entries) if (e.kind === KIND_RACK && !Session.goneOf(e)) this.windGone(e);
    return this.spool.wind({ kind: KIND_RACK, data: { device: this.device, who: this.who, rack: preset } });
  }

  get link(): string {
    return this.spool.share();
  }

  /** This device's display name, falling back to its id. */
  get who(): string {
    return deviceName() || this.device;
  }

  /**
   * Presence rides the spool's awareness: ephemeral by design (the SDK
   * expires a quiet writer after ~30 s and never persists it — no ghost
   * presence), encrypted like everything else on the link. `hello` stamps
   * who this device is; the SDK keeps the lease alive while the page lives.
   */
  private editing: string | null = null;

  hello(): void {
    this.spool.awareness?.setLocalStateField('syrup', {
      device: this.device,
      who: this.who,
      editing: this.editing,
      lifting: this.lifting,
      ...(this.shownRack ? { rack: this.shownRack } : {}),
    });
  }

  /** The card this hand is lifting on the rack; cleared on drop and after a while. */
  setLifting(id: string | null): void {
    if (this.lifting === id) return;
    this.lifting = id;
    this.hello();
    if (this.liftTimer) clearTimeout(this.liftTimer);
    if (id) this.liftTimer = setTimeout(() => this.setLifting(null), 4000);
  }

  /** The rack this desk shows, for anyone following this device (seed / offer). */
  setRackPresence(p: RackPreset | null): void {
    this.shownRack = p;
    this.hello();
  }

  /** A soft lock, never a hard one: say whose hands are on which tape.
   *  Ephemeral like the rest of awareness — walk away and it fades. */
  setEditing(sha256: string | null): void {
    if (this.editing === sha256) return;
    this.editing = sha256;
    this.hello();
  }

  /** Everyone else on the link right now. */
  peers(): Peer[] {
    const aw = this.spool.awareness;
    if (!aw) return [];
    const out: Peer[] = [];
    for (const [clientId, state] of aw.getStates()) {
      if (clientId === aw.clientID) continue;
      const p = (state as { syrup?: { device?: string; who?: string; editing?: string | null; lifting?: string | null; rack?: RackPreset | null } }).syrup;
      if (p?.device && p.device !== this.device) out.push({ device: p.device, who: p.who ?? p.device, editing: p.editing ?? null, lifting: p.lifting ?? null, rack: p.rack ?? null });
    }
    // Two tabs of one device are one person.
    return out.filter((p, i) => out.findIndex((q) => q.device === p.device) === i);
  }

  onPresence(cb: () => void): () => void {
    const aw = this.spool.awareness;
    if (!aw) return () => undefined;
    aw.on('change', cb);
    return () => aw.off('change', cb);
  }

  get status(): string {
    return this.spool.status;
  }

  onChange(cb: () => void): () => void {
    const offEntry = this.spool.on('entry', cb);
    const offStatus = this.spool.on('status', cb);
    return () => {
      offEntry();
      offStatus();
    };
  }

  note(body: string): void {
    this.spool.wind({ kind: KIND_NOTE, body, data: { device: this.device, who: this.who } });
  }

  /** Leave a thing lying in the room — a key, someday more. */
  windItem(body: string, data: Record<string, unknown>): void {
    this.spool.wind({ kind: KIND_ITEM, body, data: { device: this.device, who: this.who, ...data } });
  }

  /** Wind another spool into this one — a door in the room (VISION phase 1).
   *  `body` is the petname; the link travels at whatever grade it carries;
   *  `role` is the loom's small open vocabulary (home, next, prev, offshoot). */
  windSpool(body: string, link: string, role?: string): void {
    this.spool.wind({ kind: KIND_SPOOL, body, data: { device: this.device, who: this.who, link, ...(role ? { role } : {}) } });
  }

  /** Describe the room: a new scene crosses out the old one (the entry
   *  idiom — wind new, soft-delete old; rewind is archaeology). */
  windScene(body: string, choices: Choice[]): Entry {
    const prior = this.scene();
    if (prior) this.windGone(prior);
    return this.spool.wind({ kind: KIND_SCENE, body, data: { device: this.device, who: this.who, ...(choices.length > 0 ? { choices } : {}) } });
  }

  /** The room's scene: the latest one not crossed out, or none — in which
   *  case this is a chat room and the verbs are just words in it. */
  scene(): Entry | null {
    for (let i = this.spool.entries.length - 1; i >= 0; i -= 1) {
      const e = this.spool.entries[i];
      if (e?.kind === KIND_SCENE && !Session.goneOf(e)) return e;
    }
    return null;
  }

  /** The room's doors, as wound: petname + link, crossed-out ones skipped. */
  doors(): { entry: Entry; name: string; link: string }[] {
    const out: { entry: Entry; name: string; link: string }[] = [];
    for (const e of this.spool.entries) {
      if (e.kind !== KIND_SPOOL || Session.goneOf(e)) continue;
      const link = (e.data as { link?: string } | undefined)?.link;
      if (link) out.push({ entry: e, name: e.body, link });
    }
    return out;
  }

  /** Things lying in the room, not yet crossed out. */
  items(): Entry[] {
    return this.spool.entries.filter((e) => e.kind === KIND_ITEM && !Session.goneOf(e));
  }

  /** Say what tempo this page runs at; the other side chooses to match. */
  windTempo(bpm: number): void {
    this.spool.wind({ kind: KIND_TEMPO, data: { device: this.device, who: this.who, bpm } as unknown as Record<string, unknown> });
  }

  /** The newest tempo another device announced, if any. */
  latestTempo(): TempoAnnounce | null {
    for (let i = this.spool.entries.length - 1; i >= 0; i -= 1) {
      const e = this.spool.entries[i];
      if (e?.kind !== KIND_TEMPO) continue;
      const d = e.data as unknown as TempoAnnounce | undefined;
      if (d && d.device !== this.device && Number.isFinite(d.bpm)) return d;
    }
    return null;
  }

  windTake(data: TakeData): Entry {
    return this.spool.wind({ kind: KIND_TAKE, data: data as unknown as Record<string, unknown> });
  }

  windWav(take: Entry, data: WavData): Entry {
    return this.spool.wind({ kind: KIND_WAV, parent: take.id, data: data as unknown as Record<string, unknown> });
  }

  /** The back-and-forth: every note and take on the link, oldest first. */
  feed(): Entry[] {
    return this.spool.entries.filter((e) => e.kind === KIND_TAKE || e.kind === KIND_NOTE || e.kind === KIND_SPOOL || e.kind === KIND_ITEM);
  }

  /** Takes wound by other devices, newest last. */
  incoming(): Entry[] {
    return this.spool.entries.filter((e) => e.kind === KIND_TAKE && (e.data as TakeData | undefined)?.device !== this.device);
  }

  notes(): Entry[] {
    return this.spool.entries.filter((e) => e.kind === KIND_NOTE);
  }

  /** The full-file pointer for a take, if it has arrived. */
  static wavOf(take: Entry): Pointer | null {
    const child = take.children.find((c) => c.kind === KIND_WAV);
    return (child?.data as WavData | undefined)?.wav ?? null;
  }

  /** Who forgot this take, if someone did. Entries never unwind; a forget
   *  is one more entry, so the delete is part of the record. */
  static goneOf(take: Entry): { device?: string; who?: string } | null {
    const child = take.children.find((c) => c.kind === KIND_GONE);
    return child ? ((child.data as { device?: string; who?: string } | undefined) ?? {}) : null;
  }

  /** The take entry a plate rode out on, if it did. */
  takeOf(sha256: string): Entry | null {
    return this.spool.entries.find((e) => e.kind === KIND_TAKE && (e.data as TakeData | undefined)?.sha256 === sha256) ?? null;
  }

  /** Say a plate's tape changed: its four loops, by content hash. Anybody
   *  holding the same plate applies them — last writer wins, no locks yet
   *  (owner, 2026-08-31). */
  windMarks(sha256: string, loops: ({ in: number; out: number } | null)[]): void {
    this.spool.wind({ kind: KIND_MARKS, data: { device: this.device, who: this.who, sha256, loops } as unknown as Record<string, unknown> });
  }

  /** A rename travels: the plate by hash, its new name. Last writer wins. */
  windRename(sha256: string, name: string): void {
    this.spool.wind({ kind: KIND_RENAME, data: { device: this.device, who: this.who, sha256, name } });
  }

  incomingRenames(): Entry[] {
    return this.spool.entries.filter((e) => e.kind === KIND_RENAME && (e.data as { device?: string } | undefined)?.device !== this.device);
  }

  /** Marks entries from other devices, oldest first. */
  incomingMarks(): Entry[] {
    return this.spool.entries.filter((e) => e.kind === KIND_MARKS && (e.data as MarksData | undefined)?.device !== this.device);
  }

  /** Say a plate was forgotten here. The audio stays wherever it already is. */
  windGone(take: Entry): void {
    if (Session.goneOf(take)) return;
    this.spool.wind({ kind: KIND_GONE, parent: take.id, data: { device: this.device, who: this.who } });
  }
}
