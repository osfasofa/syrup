// What can be recorded besides the decks: the microphone, and — on desktop
// Chromium only — the audio of another tab. Both land on one input bus that
// feeds the cassette alongside the crossfader.
//
// The mic path is the platform's (raw: voice processing requested off and
// the granted settings read back); its `enableInput` connects the source to
// the node it is given, and the bus is a node. Hardware is released the
// moment a source is switched off: an open mic keeps a phone's audio session
// in play-and-record and can collapse its hardware rate.
import { disableInput, enableInput, type CaptureState } from '@sk/audio/capture';

export interface TabCapture {
  stream: MediaStream;
  source: MediaStreamAudioSourceNode;
}

export class Sources {
  /** What the cassette records: every source, summed. */
  readonly bus: GainNode;
  /** What you hear of it: the bus through a gain the `hear` toggle owns.
   *  Off by default — an open mic over speakers feeds back, and a phone's
   *  mic picks up the room you did not mean to record. */
  readonly monitor: GainNode;
  private mic: CaptureState | null = null;
  private tab: TabCapture | null = null;
  private heard = false;

  constructor(private readonly ctx: AudioContext) {
    this.bus = ctx.createGain();
    this.monitor = ctx.createGain();
    this.monitor.gain.value = 0;
    this.bus.connect(this.monitor);
  }

  get hearing(): boolean {
    return this.heard;
  }

  /** Hear the input sources, or record them silently. A short ramp: no click. */
  hear(on: boolean): void {
    this.heard = on;
    const t = this.ctx.currentTime;
    this.monitor.gain.cancelScheduledValues(t);
    this.monitor.gain.setValueAtTime(this.monitor.gain.value, t);
    this.monitor.gain.linearRampToValueAtTime(on ? 1 : 0, t + 0.01);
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
    this.mic = await enableInput(this.ctx, this.bus as unknown as AudioWorkletNode);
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
    source.connect(this.bus);
    this.tab = { stream, source };
    // The user can end sharing from the browser's own bar.
    stream.getAudioTracks()[0]?.addEventListener('ended', () => void this.setTab(false));
  }
}
