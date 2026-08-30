// Sides on disk. A side is a tape: six minutes of int24 on one track, about
// 52 MB in the browser's origin-private file system (OPFS) — the hard disk,
// not memory, and never sent anywhere. The platform has no tape deletion
// (its journal keeps everything), so the listener does its own housekeeping
// here: every side but the one under the head goes — its files, its rows,
// its journal, its marks — after its keeps were cut to the crate. The OPFS
// path is the platform's (`tape.worker.ts`, pinned 7c5eea4): a wrong pin
// shows up as a directory that is not there, never as the wrong one removed.
import type { DeckController } from '@sk/audio/deck';
import { deleteCommitsBelow, deleteTakes, putProject, takesForTape } from '@sk/storage/db';

export interface SidesReport {
  /** Sides on this device, the open one included. */
  count: number;
  /** Bytes the site holds on this device, if the browser says. */
  bytes: number | null;
}

export async function sidesReport(deck: DeckController): Promise<SidesReport> {
  const tapes = await deck.listTapes();
  let bytes: number | null = null;
  try {
    const est = await navigator.storage.estimate();
    bytes = est.usage ?? null;
  } catch {
    /* not every browser says */
  }
  return { count: tapes.length, bytes };
}

export function fmtBytes(b: number): string {
  if (b >= 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  if (b >= 1e6) return `${Math.round(b / 1e6).toString()} MB`;
  return `${Math.round(b / 1e3).toString()} kB`;
}

/** Remove every side but the open one. Returns how many went. */
export async function forgetOldSides(deck: DeckController): Promise<number> {
  const tapes = await deck.listTapes();
  const keepId = deck.tape.id;
  const old = tapes.filter((t) => t.id !== keepId);
  if (old.length === 0) return 0;
  const root = await navigator.storage.getDirectory();
  const tapesDir = await root
    .getDirectoryHandle('v1')
    .then((d) => d.getDirectoryHandle('projects'))
    .then((d) => d.getDirectoryHandle(deck.project.id))
    .then((d) => d.getDirectoryHandle('tapes'))
    .catch(() => null);
  let gone = 0;
  for (const t of old) {
    try {
      await tapesDir?.removeEntry(t.id, { recursive: true });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'NotFoundError')) throw err;
    }
    const takes = await takesForTape(deck.db, t.id);
    if (takes.length > 0) await deleteTakes(deck.db, takes.map((k) => k.id));
    await deleteCommitsBelow(deck.db, t.id, Number.MAX_SAFE_INTEGER);
    await new Promise<void>((resolve, reject) => {
      const tx = deck.db.transaction('tapes', 'readwrite');
      tx.objectStore('tapes').delete(t.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('tape row'));
    });
    try {
      localStorage.removeItem(`syrup.kept.${t.id}`);
    } catch {
      /* fine */
    }
    gone += 1;
  }
  deck.project.tapeIds = deck.project.tapeIds.filter((id) => id === keepId || !old.some((t) => t.id === id));
  await putProject(deck.db, deck.project);
  return gone;
}
