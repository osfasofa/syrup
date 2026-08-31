// Plates: the cut artifacts. A plate is a rendered stereo file with an
// identity (its sha256), a name, and the speed it was cut at. It is
// immutable: a deck plays it, the link carries it, nobody edits it.
//
// Stored in this product's own IndexedDB (`syrup-plates`): the audio as a
// Blob beside its metadata, one record per plate, keyed by sha256 — so the
// same plate arriving twice (cut here, then back from the link) is one.
import type { Pointer } from '../spool/session';

export type PlateSource = 'mine' | 'link';

export interface Plate {
  sha256: string;
  name: string;
  /** rpm the plate was cut at: 33 or 45. */
  origin: number;
  source: PlateSource;
  /** Which device cut it (the id — colours key on this). */
  device: string;
  /** What that device called itself, for display. */
  who?: string;
  frames: number;
  rate: number;
  bytes: number;
  createdAt: number;
  /** Where it is on the blob host, once it is. */
  url?: string;
  /** The low-fi preview, for the link. */
  preview?: Pointer & { rate: number };
  /** Spoken, not cut from tape: a hold-to-talk memo. */
  voice?: boolean;
}

const DB = 'syrup-plates';
const STORE = 'plates';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'sha256' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('plates: open failed'));
  });
}

interface Row extends Plate {
  audio: Blob;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('plates: request failed'));
        t.oncomplete = () => db.close();
      }),
  );
}

export async function putPlate(plate: Plate, audio: Blob): Promise<void> {
  const row: Row = { ...plate, audio };
  await tx('readwrite', (s) => s.put(row));
}

export async function updatePlate(sha256: string, patch: Partial<Plate>): Promise<void> {
  const row = (await tx('readonly', (s) => s.get(sha256))) as Row | undefined;
  if (!row) return;
  await tx('readwrite', (s) => s.put({ ...row, ...patch }));
}

export async function listPlates(): Promise<Plate[]> {
  const rows = (await tx('readonly', (s) => s.getAll())) as Row[];
  return rows
    .map((r) => {
      const p: Plate & { audio?: Blob } = { ...r };
      delete p.audio;
      return p as Plate;
    })
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function plateAudio(sha256: string): Promise<Blob | null> {
  const row = (await tx('readonly', (s) => s.get(sha256))) as Row | undefined;
  return row?.audio ?? null;
}

export async function deletePlate(sha256: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(sha256));
}
