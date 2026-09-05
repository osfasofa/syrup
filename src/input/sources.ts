// The console's inputs and its send (SOFA.md §2, UX-007). Three inputs — the
// microphone, in 1 (the floor: the crossfader's mix), in 2 (other people:
// tab audio when alone, a sofa-mate or a station when not) — and three
// places they go, each behind a switch (src/input/patch.ts): the record head
// (`bus`, what the cassette and the listener take), the ears (`monitor`, to
// the speakers), and the SEND (`send`, what you hand out — always on, with a
// media-stream tap for the wire). The cassette's own playback joins the send
// unpatched, in main.ts. In 2 is never sent: no echo across a sofa.
//
// The mic path is the platform's (raw: voice processing requested off and
// the granted settings read back); its `enableInput` connects the source to
// the node it is given. Hardware is released the moment a source is
// switched off: an open mic keeps a phone's audio session in play-and-record
// and can collapse its hardware rate.
import { disableInput, enableInput, type CaptureState } from '@sk/audio/capture';
import { canPatch, DEFAULT_PATCH, DESTS, INPUTS, patched, setPatch, type Dest, type Input, type PatchState } from './patch';

export interface TabCapture {
  stream: MediaStream;
  source: MediaStreamAudioSourceNode;
}

export class Sources {
  /** The record head: what the cassette (and the listener) take. */
  readonly bus: GainNode;
  /** The ears' share of the inputs: to the speakers, through each input's `hear`. */
  readonly monitor: GainNode;
  /** The send: what you hand out. Always on; goes nowhere until patched. */
  readonly send: GainNode;
  /** The send on a wire: a media stream for a sofa-mate or a station. */
  readonly sendTap: MediaStreamAudioDestinationNode;
  /** The inputs themselves: connect a source here. */
  readonly inputs: Record<Input, GainNode>;
  private readonly pins: Record<Input, Partial<Record<Dest, GainNode>>>;
  private readonly sendMeter: AnalyserNode;
  private readonly inMeters: Record<Input, AnalyserNode>;
  private readonly meterBuf: Float32Array<ArrayBuffer>;
  private state: PatchState = DEFAULT_PATCH;
  private mic: CaptureState | null = null;
  private tab: TabCapture | null = null;

  constructor(private readonly ctx: AudioContext) {
    this.bus = ctx.createGain();
    this.monitor = ctx.createGain();
    this.send = ctx.createGain();
    this.sendTap = ctx.createMediaStreamDestination();
    this.send.connect(this.sendTap);
    this.sendMeter = ctx.createAnalyser();
    this.sendMeter.fftSize = 1024;
    this.meterBuf = new Float32Array(new ArrayBuffer(this.sendMeter.fftSize * 4));
    this.send.connect(this.sendMeter);
    this.inputs = { mic: ctx.createGain(), in1: ctx.createGain(), in2: ctx.createGain() };
    const meter = (n: GainNode): AnalyserNode => {
      const a = ctx.createAnalyser();
      a.fftSize = 1024;
      n.connect(a);
      return a;
    };
    this.inMeters = { mic: meter(this.inputs.mic), in1: meter(this.inputs.in1), in2: meter(this.inputs.in2) };
    this.pins = { mic: {}, in1: {}, in2: {} };
    const to: Record<Dest, GainNode> = { record: this.bus, hear: this.monitor, send: this.send };
    for (const i of INPUTS) {
      for (const d of DESTS) {
        if (!canPatch(i, d)) continue;
        const g = ctx.createGain();
        g.gain.value = patched(this.state, i, d) ? 1 : 0;
        this.inputs[i].connect(g);
        g.connect(to[d]);
        this.pins[i][d] = g;
      }
    }
  }

  get patch(): PatchState {
    return this.state;
  }

  /** Throw a switch. A short ramp: no click. Welded pins are left alone. */
  setPin(input: Input, dest: Dest, on: boolean): void {
    if (!canPatch(input, dest)) return;
    this.state = setPatch(this.state, input, dest, on);
    const g = this.pins[input][dest];
    if (!g) return;
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(on ? 1 : 0, t + 0.01);
  }

  pin(input: Input, dest: Dest): boolean {
    return patched(this.state, input, dest);
  }

  /** Is anything heard back? (The old `hear` — mic or in 2 to the ears.) */
  get hearing(): boolean {
    return this.pin('mic', 'hear') || this.pin('in2', 'hear');
  }

  /** Hear the mic and in 2, or not — both at once (the old switch, kept). */
  hear(on: boolean): void {
    this.setPin('mic', 'hear', on);
    this.setPin('in2', 'hear', on);
  }

  /** The send's level right now, 0…1 (peak of the last block). */
  sendPeak(): number {
    return this.peakOf(this.sendMeter);
  }

  /** An input's level right now, before its pins. */
  peak(input: Input): number {
    return this.peakOf(this.inMeters[input]);
  }

  private peakOf(a: AnalyserNode): number {
    a.getFloatTimeDomainData(this.meterBuf);
    let peak = 0;
    for (let i = 0; i < this.meterBuf.length; i++) {
      const v = Math.abs(this.meterBuf[i] ?? 0);
      if (v > peak) peak = v;
    }
    return peak;
  }

  /** A live source (a sofa-mate's send, a station) on in 2; returns the way to unplug it. */
  attachLive(node: AudioNode): () => void {
    node.connect(this.inputs.in2);
    return () => {
      try {
        node.disconnect(this.inputs.in2);
      } catch {
        /* already gone */
      }
    };
  }

  get micOn(): boolean {
    return this.mic !== null;
  }
  get tabOn(): boolean {
    return this.tab !== null;
  }
  /** Did the mic come back raw (all three processing constraints off)? */
  get micRaw(): boolean | null {
    return this.mic ? this.mic.raw : null;
  }

  /** Where tab audio can be asked for at all. Not a promise it will be granted. */
  static get tabPossible(): boolean {
    return typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  }

  async setMic(on: boolean): Promise<void> {
    if (on === this.micOn) return;
    if (!on) {
      if (this.mic) disableInput(this.mic);
      this.mic = null;
      return;
    }
    // The platform types the target as its worklet node; any AudioNode
    // works, since all it does is `source.connect(node)`.
    this.mic = await enableInput(this.ctx, this.inputs.mic as unknown as AudioWorkletNode);
  }

  async setTab(on: boolean): Promise<void> {
    if (on === this.tabOn) return;
    if (!on) {
      if (this.tab) {
        this.tab.source.disconnect();
        for (const t of this.tab.stream.getTracks()) t.stop();
      }
      this.tab = null;
      return;
    }
    if (!Sources.tabPossible) throw new Error('tab audio is not available in this browser — desktop Chrome only');
    // Chrome refuses audio without video; the video track is stopped at once.
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true,
      // Chromium extras: system audio where offered; never this tab (feedback).
      ...({ systemAudio: 'include', selfBrowserSurface: 'exclude', preferCurrentTab: false } as Record<string, unknown>),
    });
    for (const v of stream.getVideoTracks()) v.stop();
    if (stream.getAudioTracks().length === 0) {
      for (const t of stream.getTracks()) t.stop();
      throw new Error('no audio was shared — tick "share tab audio" in the picker');
    }
    const source = this.ctx.createMediaStreamSource(stream);
    source.connect(this.inputs.in2);
    this.tab = { stream, source };
    // The user can end sharing from the browser's own bar.
    stream.getAudioTracks()[0]?.addEventListener('ended', () => void this.setTab(false));
  }
}
