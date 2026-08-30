// The one server-side thing in the product: presigning uploads for Vercel
// Blob. The page asks this route for a presigned URL and then PUTs the
// bytes straight to the blob host, which allows any origin — the legacy
// client-token flow had the browser PUT to vercel.com/api/blob, which no
// browser may do (no CORS). This route only says what may be uploaded and
// how big. It needs the store's token and webhook public key in the
// project's env (created by attaching a Blob store to the project).
//
// Honesty: blobs are public at unguessable URLs. The page says so where a
// take is shared.
import { issueSignedToken, presignUrl } from '@vercel/blob';
import { handleUploadPresigned, type HandleUploadPresignedBody } from '@vercel/blob/client';

const MAX_PREVIEW = 4 * 1024 * 1024;
const MAX_WAV = 200 * 1024 * 1024;

/** Vercel names env vars BLOB_*, or <PREFIX>_* when the store was attached
 *  with a custom prefix; take whichever is present. */
function fromEnv(suffix: string): string | undefined {
  const env = process.env;
  const direct = env[`BLOB_${suffix}`];
  if (direct) return direct;
  const key = Object.keys(env).find((k) => k.endsWith(`_${suffix}`));
  return key ? env[key] : undefined;
}

export async function POST(request: Request): Promise<Response> {
  const token = fromEnv('READ_WRITE_TOKEN');
  const webhookPublicKey = fromEnv('WEBHOOK_PUBLIC_KEY');
  if (!token || !webhookPublicKey) {
    return Response.json({ error: 'no blob store is attached to this deployment' }, { status: 503 });
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: 'bad request' }, { status: 400 });
  }
  // The store is PRIVATE (its kind, chosen when it was attached): nothing
  // in it has a public URL. So the receiving side asks here for a
  // short-lived presigned GET of a pathname it got from the session — the
  // link is the secret, this route just stamps it for the blob host.
  const get = raw as { type?: string; pathname?: string };
  if (get.type === 'syrup.presign-get' && typeof get.pathname === 'string' && get.pathname.startsWith('syrup/')) {
    try {
      const signed = await issueSignedToken({
        token,
        pathname: get.pathname,
        operations: ['get'],
        validUntil: Date.now() + 10 * 60 * 1000,
      });
      const { presignedUrl } = await presignUrl(signed, { operation: 'get', pathname: get.pathname, access: 'private' });
      return Response.json({ url: presignedUrl });
    } catch (err) {
      return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
    }
  }
  const body = raw as HandleUploadPresignedBody;
  try {
    const json = await handleUploadPresigned({
      body,
      request,
      webhookPublicKey,
      getSignedToken: async (pathname) => {
        const preview = pathname.includes('/preview/');
        const signed = await issueSignedToken({
          token,
          pathname,
          operations: ['put'],
          allowedContentTypes: ['audio/wav', 'audio/x-wav'],
          maximumSizeInBytes: preview ? MAX_PREVIEW : MAX_WAV,
          validUntil: Date.now() + 10 * 60 * 1000,
        });
        // Public, or nobody can hear it: the plate's whole point is the
        // unguessable URL a friend can fetch.
        return { token: signed, urlOptions: { addRandomSuffix: true, access: 'public' } };
      },
    });
    return Response.json(json);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
