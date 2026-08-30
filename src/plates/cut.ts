// Cutting: a mark on a tape becomes a plate. The region is rendered through
// the limiter (the export path), hashed, stored with its metadata, and
// handed back. Cut at 45 unless told otherwise. This is the one transition
// in the model; everything after it is a file.
import type { DeckController } from '@sk/audio/deck';
import { sha256 } from '../share/sha';
import { putPlate, type Plate } from './store';

export async function cutPlate(
  deck: DeckController,
  region: { start: number; stop: number },
  name: string,
  device: string,
  origin = 45,
  trackMask = 0xf,
): Promise<Plate> {
  const r = await deck.exportWav(region.start, region.stop, trackMask);
  const wav = r.wav as ArrayBuffer;
  const id = await sha256(wav);
  const plate: Plate = {
    sha256: id,
    name,
    origin,
    source: 'mine',
    device,
    frames: r.frames,
    rate: deck.tape.sampleRate,
    bytes: wav.byteLength,
    createdAt: Date.now(),
  };
  await putPlate(plate, new Blob([wav], { type: 'audio/wav' }));
  return plate;
}
