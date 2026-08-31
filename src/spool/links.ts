// The desk of links: what this device knows about every spool it has held —
// who was there, how much tape, when — so a link can be found again, or
// forgotten. The spools SDK keeps the spools themselves (stash.list/forget:
// the local database and registry row; a forget removes THIS device's copy,
// never a peer's). This module only keeps the human metadata beside them,
// in localStorage, keyed by spool code.
import { stash, type StashedSpool } from 'spools';
import { intents, clearIntent } from '../share/intent';

const META = 'syrup.linkmeta.';

export interface LinkMeta {
  /** Names seen on the link (self included), most recent last. */
  who: string[];
  /** Takes on the link when last seen. */
  takes: number;
  lastSeen: number;
}

export function readMeta(code: string): LinkMeta | null {
  try {
    return JSON.parse(localStorage.getItem(META + code) ?? 'null') as LinkMeta | null;
  } catch {
    return null;
  }
}

export function writeMeta(code: string, meta: LinkMeta): void {
  try {
    localStorage.setItem(META + code, JSON.stringify(meta));
  } catch {
    /* fine */
  }
}

export interface DeskLink extends StashedSpool {
  meta: LinkMeta | null;
}

export async function deskLinks(): Promise<DeskLink[]> {
  const rows = await stash.list();
  return rows.map((r) => ({ ...r, meta: readMeta(r.code) }));
}

/** Give a spool a name of this device's own. */
export function labelLink(code: string, label: string): void {
  stash.label(code, label);
}

/** Forget one link on this device: its local database, its metadata, its
 *  share intents. The audio plates it carried stay in the crate. */
export async function forgetLink(code: string): Promise<void> {
  await stash.forget(code);
  try {
    localStorage.removeItem(META + code);
  } catch {
    /* fine */
  }
  for (const sha of intents(code)) clearIntent(code, sha);
  try {
    localStorage.removeItem(`syrup.intents.${code}`);
  } catch {
    /* fine */
  }
}
