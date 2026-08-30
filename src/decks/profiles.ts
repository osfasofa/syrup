// One IndexedDB — and therefore one OPFS project/tape tree — per turntable.
//
// Two `DeckController`s on the SAME profile open the same `store.pcm` through
// two exclusive sync-access handles, and the second boot throws. The
// platform's storage seam (`DbProfile`, ADR-0002) makes the split free: the
// interchange object is the tape block format, not the database. "The same
// record on both decks" is the same WAV imported into both tapes.
import type { DbProfile } from '@sk/storage/db';

export const DECK_A: DbProfile = { name: 'syrup-a' };
export const DECK_B: DbProfile = { name: 'syrup-b' };
/** The cassette: the third transport, the only one that records. */
export const DECK_C: DbProfile = { name: 'syrup-c' };
/** The listener: always recording the master and the inputs. */
export const DECK_L: DbProfile = { name: 'syrup-listen' };
