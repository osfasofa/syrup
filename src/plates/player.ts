// The crate's player: a cassette deck with no record button. The chosen
// item's waveform on a strip, a head across it, play and stop, stereo out
// through the speakers. It plays plates and records (decoded once each and
// kept), and a ghost's preview. It is deliberately less than a deck: no
// speed, no loop, no scratch — you audition here and put it on a deck to
// play it.
export interface PlayerSource {
  key: string;
  name: string;
  /** Decoded audio, or a promise that resolves to it. */
  audio: () => Promise<AudioBuffer | null>;
}

const BINS = 480;

export class PlatePlayer {
  private readonly cx: CanvasRenderingContext2D;
  private source: PlayerSource | null = null;
  private buffer: AudioBuffer | null = null;
  private wave: { min: Float32Array; max: Float32Array } | null = null;
  private node: AudioBufferSourceNode | null = null;
  private startedAt = 0;
  private loading = false;
  private readonly decoded = new Map<string, AudioBuffer>();

  constructor(
    private readonly ctx: AudioContext,
    private readonly canvas: HTMLCanvasElement,
    private readonly playBtn: HTMLButtonElement,
    private readonly stopBtn: HTMLButtonElement,
    private readonly onChange: () => void,
  ) {
    const cx = canvas.getContext('2d');
    if (!cx) throw new Error('no 2d context');
    this.cx = cx;
    playBtn.addEventListener('click', () => void this.play());
    stopBtn.addEventListener('click', () => this.stop());
  }

  get playing(): boolean {
    return this.node !== null;
  }

  /** Show `src` on the strip; stops whatever was playing. */
  async load(src: PlayerSource | null): Promise<void> {
    if (src?.key === this.source?.key) return;
    this.stop();
    this.source = src;
    this.buffer = null;
    this.wave = null;
    if (!src) {
      this.onChange();
      return;
    }
    const cached = this.decoded.get(src.key);
    if (cached) {
      this.buffer = cached;
      this.wave = waveOf(cached);
      this.onChange();
      return;
    }
    this.loading = true;
    this.onChange();
    try {
      const b = await src.audio();
      // The chosen item may have moved on while decoding.
      if (this.source?.key !== src.key) return;
      if (b) {
        this.decoded.set(src.key, b);
        this.buffer = b;
        this.wave = waveOf(b);
      }
    } finally {
      this.loading = false;
      this.onChange();
    }
  }

  async play(): Promise<void> {
    if (this.node) {
      this.stop();
      return;
    }
    if (!this.buffer) return;
    if (this.ctx.state !== 'running') await this.ctx.resume();
    const n = this.ctx.createBufferSource();
    n.buffer = this.buffer;
    n.connect(this.ctx.destination);
    n.onended = () => {
      if (this.node === n) this.node = null;
      this.onChange();
    };
    n.start();
    this.node = n;
    this.startedAt = this.ctx.currentTime;
    this.onChange();
  }

  stop(): void {
    if (!this.node) return;
    try {
      this.node.stop();
    } catch {
      /* already ended */
    }
    this.node = null;
    this.onChange();
  }

  /** Once per frame: the strip with the head across it. */
  frame(): void {
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = this.cx;
    g.clearRect(0, 0, w, h);
    this.playBtn.textContent = this.node ? 'stop' : 'play';
    this.playBtn.disabled = !this.buffer;
    this.stopBtn.disabled = !this.node;
    if (!this.wave || !this.buffer) {
      if (this.loading) {
        g.fillStyle = '#8a7a96';
        g.font = `${String(Math.round(h * 0.28))}px ui-monospace, monospace`;
        g.textAlign = 'center';
        g.fillText('loading…', w / 2, h / 2 + h * 0.1);
      }
      return;
    }
    const mid = h / 2;
    const amp = h * 0.46;
    const colW = w / BINS;
    g.fillStyle = 'rgba(200, 150, 240, 0.8)';
    for (let b = 0; b < BINS; b += 1) {
      const lo = this.wave.min[b] ?? 0;
      const hi = this.wave.max[b] ?? 0;
      if (lo === 0 && hi === 0) continue;
      const top = mid - hi * amp;
      const bot = mid - lo * amp;
      g.fillRect(b * colW, top, Math.max(1, colW), Math.max(1, bot - top));
    }
    if (this.node) {
      const t = (this.ctx.currentTime - this.startedAt) / this.buffer.duration;
      const x = Math.min(w, Math.max(0, t * w));
      g.fillStyle = '#ffffff';
      g.fillRect(x - 1, 0, 2, h);
    }
  }
}

function waveOf(buffer: AudioBuffer): { min: Float32Array; max: Float32Array } {
  const n = buffer.length;
  const ch = buffer.numberOfChannels;
  const min = new Float32Array(BINS);
  const max = new Float32Array(BINS);
  const per = n / BINS;
  const chans = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  let peak = 0;
  for (let b = 0; b < BINS; b += 1) {
    const i0 = Math.floor(b * per);
    const i1 = Math.max(i0 + 1, Math.min(n, Math.floor((b + 1) * per)));
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = i0; i < i1; i += 1) {
      let v = 0;
      for (const d of chans) v += d[i] ?? 0;
      v /= ch;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    min[b] = lo === Infinity ? 0 : lo;
    max[b] = hi === -Infinity ? 0 : hi;
    peak = Math.max(peak, Math.abs(lo), Math.abs(hi));
  }
  if (peak > 0) {
    for (let b = 0; b < BINS; b += 1) {
      min[b] = (min[b] ?? 0) / peak;
      max[b] = (max[b] ?? 0) / peak;
    }
  }
  return { min, max };
}
