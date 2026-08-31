// What THIS link was asked to carry. A plate only queues, retries and shows
// as "sending" on the link it was cut or dropped on — a fresh link starts
// clean instead of re-sharing every plate the device ever made (the owner
// found a new session's chat flooded with months of old takes). Kept per
// spool code, per browser; an intent clears itself once the take is wound.
const KEY = 'syrup.intents.';

export function intents(code: string): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY + code) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markIntent(code: string, sha256: string): void {
  try {
    const list = intents(code);
    if (!list.includes(sha256)) localStorage.setItem(KEY + code, JSON.stringify([...list, sha256].slice(-200)));
  } catch {
    /* fine */
  }
}

export function clearIntent(code: string, sha256: string): void {
  try {
    localStorage.setItem(KEY + code, JSON.stringify(intents(code).filter((s) => s !== sha256)));
  } catch {
    /* fine */
  }
}
