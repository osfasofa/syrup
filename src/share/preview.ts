// The low-fidelity preview that goes up first: the take, mono, decimated
// 4:1, 16-bit — about 24 KB per second at 48 kHz, so a friend hears the take
// seconds after it ends and the full plate fills in behind it. Decoded with
// the browser's decoder (the export is an int24 WAV), summed to mono, boxcar
// averaged over each group of four samples (a crude but honest anti-alias),
// and written as a plain WAV so the receiver can decode it with the same
// decoder. Opus would be smaller but needs either MediaRecorder (real-time
// only) or a muxer; not for v1.
export const PREVIEW_DECIMATE = 4;
/** The preview must fit whatever take it is a preview of: past this many
 *  bytes the decimation deepens (the owner's take 8 was refused wholesale —
 *  a fixed 4:1 blew the route's cap on a long take). */
const PREVIEW_TARGET_BYTES = 3.5 * 1024 * 1024;

export interface Preview {
  blob: Blob;
  /** The preview's own sample rate — the receiver decodes with this. */
  rate: number;
}

export async function encodePreview(ctx: BaseAudioContext, wav: ArrayBuffer): Promise<Preview> {
  const buffer = await ctx.decodeAudioData(wav.slice(0));
  const n = buffer.length;
  const ch = buffer.numberOfChannels;
  const mono = new Float32Array(n);
  for (let c = 0; c < ch; c += 1) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < n; i += 1) mono[i] = (mono[i] ?? 0) + (d[i] ?? 0) / ch;
  }
  const dec = Math.max(PREVIEW_DECIMATE, Math.ceil((n * 2) / PREVIEW_TARGET_BYTES));
  const outN = Math.floor(n / dec);
  const pcm = new Int16Array(outN);
  for (let i = 0; i < outN; i += 1) {
    let acc = 0;
    for (let k = 0; k < dec; k += 1) acc += mono[i * dec + k] ?? 0;
    const v = Math.max(-1, Math.min(1, acc / dec));
    pcm[i] = Math.round(v * 32767);
  }
  const rate = Math.max(3000, Math.round(buffer.sampleRate / dec));
  return { blob: new Blob([wavHeader(outN, rate), pcm], { type: 'audio/wav' }), rate };
}

function wavHeader(frames: number, rate: number): ArrayBuffer {
  const b = new ArrayBuffer(44);
  const dv = new DataView(b);
  const w = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i += 1) dv.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  dv.setUint32(4, 36 + frames * 2, true);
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
  dv.setUint32(40, frames * 2, true);
  return b;
}
