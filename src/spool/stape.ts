// The session's timeline: every take on the link, laid end to end in the
// order they were wound — a tape of REFERENCES, not a tape file. Nothing
// here touches the platform's decks or a byte of OPFS: the clips are the
// plates already on this device (or their previews, or their declared
// lengths as silence while the bytes are still travelling), decoded on
// demand and kept in memory. Everyone holding the link derives the same
// timeline from the same entries, so it is synced by construction.
//
// The transport is deliberately small: play forward, play backward, stop,
// and a hand that drags the head (silent — this tape has no varispeed;
// the decks are for that). Clip boundaries are crossed on the frame clock,
// so a transition can be a frame late; a reel, not a sampler.
export interface STapeClip {
  /** The take entry's id. */
  id: string;
  sha: string | null;
  name: string;
  who: string;
  /** The cutter's device id — colours key on this. */
  device: string;
  voice: boolean;
  /** Seconds, from the take's declared frames/rate. */
  secs: number;
  /** Timeline start, seconds. */
  at: number;
  mine: boolean;
}

export interface STapeAudio {
  /** The decoded audio for a plate, if this device holds it. */
  audioOf(sha: string): Promise<AudioBuffer | null>;
}

export class SessionTape {
  clips: STapeClip[] = [];
  total = 0;
  /** Head position, seconds along the timeline. */
  head = 0;
  /** 0 stopped; +1 forward; -1 backward. */
  dir = 0;
  /** Playing one clip alone: its id, and where to stop. */
  soloId: string | null = null;
  private stopAt: number | null = null;
  private anchorT = 0;
  private anchorHead = 0;
  private src: AudioBufferSourceNode | null = null;
  private srcClip: string | null = null;
  private readonly fwd = new Map<string, AudioBuffer>();
  private readonly rev = new Map<string, AudioBuffer>();
  private loading = new Set<string>();

  constructor(
    private readonly ctx: AudioContext,
    private readonly store: STapeAudio,
    private readonly onChange: () => void,
  ) {}

  /** Re-derive the timeline from the link's takes (oldest first, gone skipped). */
  rebuild(clips: Omit<STapeClip, 'at'>[]): void {
    let at = 0;
    this.clips = clips.map((c) => {
      const done = { ...c, at };
      at += c.secs;
      return done;
    });
    this.total = at;
    if (this.head > this.total) this.head = this.total;
  }

  play(dir: 1 | -1): void {
    if (this.total <= 0) return;
    this.soloId = null;
    this.stopAt = null;
    if (this.dir === dir) {
      this.stop();
      return;
    }
    this.killSrc();
    // Off the end in the direction asked: come back around.
    if (dir > 0 && this.head >= this.total - 0.01) this.head = 0;
    if (dir < 0 && this.head <= 0.01) this.head = this.total;
    this.dir = dir;
    this.anchorT = this.ctx.currentTime;
    this.anchorHead = this.head;
    this.onChange();
  }

  stop(): void {
    this.dir = 0;
    this.soloId = null;
    this.stopAt = null;
    this.killSrc();
    this.onChange();
  }

  /** Play one clip alone, at its spot on the tape: from its start, stopping
   *  at its end — the chat's play is the timeline playing. */
  playClip(id: string): void {
    const c = this.clips.find((x) => x.id === id);
    if (!c) return;
    this.killSrc();
    this.head = c.at + 0.0001;
    this.dir = 1;
    this.anchorT = this.ctx.currentTime;
    this.anchorHead = this.head;
    this.soloId = id;
    this.stopAt = c.at + c.secs;
    this.onChange();
  }

  /** The hand: put the head somewhere (silent). */
  seek(t: number): void {
    this.soloId = null;
    this.stopAt = null;
    this.head = Math.max(0, Math.min(this.total, t));
    this.anchorT = this.ctx.currentTime;
    this.anchorHead = this.head;
    this.killSrc();
    this.onChange();
  }

  private killSrc(): void {
    try {
      this.src?.stop();
    } catch {
      /* already done */
    }
    this.src = null;
    this.srcClip = null;
  }

  private clipAt(t: number): STapeClip | null {
    return this.clips.find((c) => t >= c.at && t < c.at + c.secs) ?? null;
  }

  /** Reversed copy, cached: reverse playback is a forward source of it. */
  private reversed(sha: string, buf: AudioBuffer): AudioBuffer {
    const had = this.rev.get(sha);
    if (had) return had;
    const out = this.ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c += 1) {
      const src = buf.getChannelData(c);
      const dst = out.getChannelData(c);
      for (let i = 0; i < src.length; i += 1) dst[i] = src[src.length - 1 - i] ?? 0;
    }
    this.rev.set(sha, out);
    return out;
  }

  /** Once per frame: advance the clock, cross boundaries, start sources. */
  frame(): void {
    if (this.dir === 0) return;
    this.head = this.anchorHead + (this.ctx.currentTime - this.anchorT) * this.dir;
    if (this.stopAt !== null && this.dir > 0 && this.head >= this.stopAt) {
      this.head = this.stopAt;
      this.stop();
      return;
    }
    if ((this.dir > 0 && this.head >= this.total) || (this.dir < 0 && this.head <= 0)) {
      this.head = Math.max(0, Math.min(this.total, this.head));
      this.stop();
      return;
    }
    const clip = this.clipAt(this.head);
    if (!clip) return;
    if (this.srcClip === clip.id) return; // already sounding (or known silent)
    // Entering a clip: play it from where the head stands, the way we face.
    this.srcClip = clip.id;
    try {
      this.src?.stop();
    } catch {
      /* fine */
    }
    this.src = null;
    if (!clip.sha) return;
    const buf = this.fwd.get(clip.sha);
    if (!buf) {
      if (!this.loading.has(clip.sha)) {
        this.loading.add(clip.sha);
        void this.store.audioOf(clip.sha).then((b) => {
          this.loading.delete(clip.sha ?? '');
          if (b && clip.sha) {
            this.fwd.set(clip.sha, b);
            if (this.srcClip === clip.id) this.srcClip = null; // try again next frame
          }
        });
      }
      return; // silent until it arrives
    }
    const into = this.head - clip.at;
    const node = this.ctx.createBufferSource();
    node.buffer = this.dir > 0 ? buf : this.reversed(clip.sha, buf);
    node.connect(this.ctx.destination);
    const offset = this.dir > 0 ? into : Math.max(0, clip.secs - into);
    node.start(undefined, Math.max(0, Math.min(Math.max(0, buf.duration - 0.001), offset)));
    node.onended = () => {
      if (this.src === node) this.src = null;
    };
    this.src = node;
  }
}
