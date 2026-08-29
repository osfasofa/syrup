/** SHA-256 of some bytes, as lowercase hex — the identity a spool entry carries. */
export async function sha256(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  // A copy into a plain ArrayBuffer: subtle.digest refuses a view over a
  // SharedArrayBuffer, and the type system cannot tell which one it has.
  const buf = new Uint8Array(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  const digest = await crypto.subtle.digest('SHA-256', buf.buffer as ArrayBuffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
