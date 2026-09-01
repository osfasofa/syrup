// Hold to talk: the mic straight to a plate. The browser's recorder runs
// while the finger is down (60 s at most), the compressed take is decoded
// once, summed to mono and written as a plain 16-bit WAV — the same shape
// every other plate has, so it cuts to the crate and rides the link like
// anything cut from tape. The mic stream is closed the moment the finger
// lifts: no open mic outlives the gesture.
export class MemoRecorder {
  private rec: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private timer = 0;

  get recording(): boolean {
    return this.rec !== null;
  }

  async start(): Promise<void> {
    if (this.rec) return;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    const rec = new MediaRecorder(this.stream);
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    rec.start();
    this.rec = rec;
    this.timer = window.setTimeout(() => void this.stop(), 60_000);
  }

  /** Stop and hand back what was said (null if nothing was). */
  async stop(): Promise<Blob | null> {
    const rec = this.rec;
    if (!rec) return null;
    this.rec = null;
    clearTimeout(this.timer);
    const done = new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
    });
    if (rec.state !== 'inactive') rec.stop();
    await done;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    const out = new Blob(this.chunks, { type: rec.mimeType });
    this.chunks = [];
    return out.size > 0 ? out : null;
  }
}

/** Decode whatever the recorder produced and write it as a mono 16-bit WAV. */
export async function memoToWav(ctx: BaseAudioContext, spoken: Blob): Promise<{ wav: Blob; frames: number; rate: number } | null> {
  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(await spoken.arrayBuffer());
  } catch {
    return null;
  }
  if (buffer.length < 256) return null;
  return encodeWav(buffer);
}

/** Mono 16-bit WAV from any AudioBuffer — the one encoder in the house. */
export function encodeWav(buffer: AudioBuffer): { wav: Blob; frames: number; rate: number } {
  const n = buffer.length;
  const ch = buffer.numberOfChannels;
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i += 1) {
    let v = 0;
    for (let c = 0; c < ch; c += 1) v += buffer.getChannelData(c)[i] ?? 0;
    pcm[i] = Math.round(Math.max(-1, Math.min(1, v / ch)) * 32767);
  }
  const rate = Math.round(buffer.sampleRate);
  const b = new ArrayBuffer(44);
  const dv = new DataView(b);
  const w = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i += 1) dv.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  dv.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  w(36, 'data');
  dv.setUint32(40, n * 2, true);
  return { wav: new Blob([b, pcm], { type: 'audio/wav' }), frames: n, rate };
}
