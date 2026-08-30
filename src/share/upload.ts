// Uploading a file to the blob host, with the token route deciding what is
// allowed. Retries with backoff: a phone on a bad connection is the normal
// case, not the edge case. A missing store (the route answering 503) is
// reported as such, in words, and not retried — nothing will change.
import { uploadPresigned } from '@vercel/blob/client';

export class NoStoreError extends Error {}

export interface Uploaded {
  url: string;
  bytes: number;
}

export async function putBlob(path: string, blob: Blob, onAttempt?: (n: number) => void): Promise<Uploaded> {
  const delays = [0, 1500, 4000, 10000, 20000];
  let last: unknown = null;
  for (let attempt = 0; attempt < delays.length; attempt += 1) {
    if (delays[attempt]) await new Promise((r) => setTimeout(r, delays[attempt]));
    onAttempt?.(attempt + 1);
    try {
      const res = await uploadPresigned(path, blob, {
        access: 'public',
        handleUploadUrl: '/api/blob',
        contentType: 'audio/wav',
      });
      return { url: res.url, bytes: blob.size };
    } catch (err) {
      last = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (/503|no blob store/i.test(msg)) throw new NoStoreError('no blob store is attached to this deployment');
      // The route is missing (a dev server, a static host): the SDK reports
      // it as a token it could not retrieve. Nothing will change; say so now.
      if (/404|Unexpected token|not valid JSON|retrieve the client token/i.test(msg)) {
        throw new NoStoreError('no upload route here — takes share from the deployed site');
      }
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}
