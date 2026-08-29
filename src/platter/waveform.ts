// The record's waveform, as the groove will draw it: one peak per bin along
// the record, mono, 0…1. Computed once when a record goes on (from the same
// int24 render the export path makes), then re-laid along the spiral every
// frame through the slinky map — so the picture costs a few thousand line
// segments per frame and no audio work at all.

export async function waveformOf(ctx: BaseAudioContext, wav: ArrayBuffer, bins: number): Promise<Float32Array> {
  const buffer = await ctx.decodeAudioData(wav.slice(0));
  const n = buffer.length;
  const ch = buffer.numberOfChannels;
  const out = new Float32Array(bins);
  const per = n / bins;
  for (let c = 0; c < ch; c += 1) {
    const d = buffer.getChannelData(c);
    for (let b = 0; b < bins; b += 1) {
      const i0 = Math.floor(b * per);
      const i1 = Math.min(n, Math.floor((b + 1) * per));
      let m = 0;
      for (let i = i0; i < i1; i += 1) {
        const v = Math.abs(d[i] ?? 0);
        if (v > m) m = v;
      }
      if (m > (out[b] ?? 0)) out[b] = m;
    }
  }
  // Normalise to the record's own loudest moment, so a quiet record still
  // draws as a record and not as a hairline.
  let peak = 0;
  for (let b = 0; b < bins; b += 1) if ((out[b] ?? 0) > peak) peak = out[b] ?? 0;
  if (peak > 0) for (let b = 0; b < bins; b += 1) out[b] = (out[b] ?? 0) / peak;
  return out;
}
