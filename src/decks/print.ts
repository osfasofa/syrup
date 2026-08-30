// Getting a record onto a turntable: the interim "print" path.
//
// The platform has no PCM import into a tape yet (its worker protocol reserves
// `import` and does not implement it — VENDOR.md, "asks"). Until that lands
// the honest way in is the only write path the deck has: play the decoded
// file INTO the deck's input at 1× and record it, exactly as a cassette is
// dubbed. It takes as long as the file does, and the tape's stock prints on
// the way in, which is what a dub does. This file is deleted the day the
// import op arrives; nothing here is worth keeping past that.
import type { DeckController } from '@sk/audio/deck';
import { BLOCK_FRAMES, STOCK_NONE, XPORT } from '@sk/audio/tape-fmt.gen';

export interface PrintProgress {
  /** 0..1 of the file's duration elapsed. */
  (fraction: number): void;
}

/**
 * Decode `file` (any format the browser decodes; WAV is the promise) and print
 * it onto track 1 of `deck`'s tape from frame 0, replacing what was there.
 * Resolves when the punch-out has been requested. Refuses — never silently —
 * when the deck cannot record at the context rate.
 */
export async function printFile(
  ctx: AudioContext,
  deck: DeckController,
  file: File,
  onProgress: PrintProgress,
): Promise<{ frames: number }> {
  const bytes = await file.arrayBuffer();
  const buffer = await ctx.decodeAudioData(bytes);
  const frames = Math.min(buffer.length, deck.tape.lengthFrames - BLOCK_FRAMES);
  if (frames <= 0) throw new Error('the tape is shorter than this file');
  if (deck.tape.sampleRate !== ctx.sampleRate) {
    throw new Error(
      `this tape runs at ${String(deck.tape.sampleRate)} Hz but audio is at ${String(ctx.sampleRate)} Hz — reopen the app to relink them`,
    );
  }

  // A clean surface to print on: whatever was on the deck is gone. One
  // journal commit, so undo can bring it back.
  if (deck.tape.clips[0]?.length) await deck.erase(0, 0, deck.tape.lengthFrames);
  // And no loop: a loop left on from the record before (a lit slot, the
  // record's own wrap) would wrap the print at the old out point and stack
  // the new record on itself. The deck's loop is set again once the print
  // is down and the new record's bounds are known.
  deck.setLoop(0, 0, false);

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(deck.engine.node);

  // The deck refuses REC_START while it is braking, and a seek sent to a
  // braking transport is parked until it stops. Let it come to rest first —
  // it is a machine, and it does not punch in mid-brake.
  deck.stop();
  const stopped = await waitFor(deck, () => deck.status().state === XPORT.STOPPED, 3000);
  if (!stopped) {
    src.disconnect();
    throw new Error('the deck did not come to rest — try again');
  }
  deck.speed(1);
  deck.setStock(STOCK_NONE); // a record is not a cassette: print it raw
  deck.seek(0);
  deck.arm(0b0001);
  deck.record(0);
  deck.monitor(true);

  // The deck refuses REC_START in one case (rate mismatch, guarded above); if
  // it ever refuses anyway, say so rather than starting a source into nothing.
  const started = await waitFor(deck, () => deck.status().recording, 1200);
  if (!started) {
    src.disconnect();
    deck.arm(0);
    throw new Error('the deck did not start recording — try again');
  }

  const t0 = ctx.currentTime;
  src.start();
  const done = new Promise<void>((resolve) => {
    src.onended = () => resolve();
  });
  const progress = setInterval(() => {
    deck.tick();
    onProgress(Math.min(1, (ctx.currentTime - t0) / buffer.duration));
  }, 100);
  await done;
  clearInterval(progress);
  // The punch-out tail (splice fade) streams for a few hundred frames after
  // REC_STOP; do not disarm yet — the deck's take tracking closes the take.
  deck.recordStop();
  src.disconnect();
  deck.monitor(false);
  const closed = await waitFor(deck, () => !deck.status().recording, 2000);
  if (!closed) throw new Error('the take did not close after the file ended');
  // The take is on tape once its clip exists — that is the journal commit
  // landing, and it is what "loaded" means. Anything less is a lie.
  const committed = await waitFor(deck, () => (deck.tape.clips[0]?.length ?? 0) > 0, 4000);
  if (!committed) throw new Error('the take never reached the tape');
  deck.stop();
  deck.seek(0);
  onProgress(1);
  return { frames };
}

/**
 * Poll `cond` every 50 ms, ticking the deck each time. The deck's take
 * tracking (begin, end, the journal commit) rides on `tick()`, which the page
 * drives from requestAnimationFrame — and rAF stops dead in a background tab.
 * A print that outlives the user's attention must still close its take.
 */
function waitFor(deck: DeckController, cond: () => boolean, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const poll = (): void => {
      deck.tick();
      if (cond()) resolve(true);
      else if (performance.now() - t0 > ms) resolve(false);
      else setTimeout(poll, 50);
    };
    poll();
  });
}
