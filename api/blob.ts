// The one server-side thing in the product: minting client-upload tokens for
// Vercel Blob. The page uploads straight to the blob host; this route only
// says what may be uploaded and how big. It needs BLOB_READ_WRITE_TOKEN in
// the project's env (created by attaching a Blob store to the project).
//
// Honesty: blobs are public at unguessable URLs. The page says so where a
// take is shared.
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';

const MAX_PREVIEW = 4 * 1024 * 1024;
const MAX_WAV = 200 * 1024 * 1024;

/** The store's token. Vercel names it BLOB_READ_WRITE_TOKEN, or
 *  <PREFIX>_READ_WRITE_TOKEN when the store was attached with a custom
 *  prefix; take whichever is present. */
function storeToken(): string | undefined {
  const env = process.env;
  const direct = env['BLOB_READ_WRITE_TOKEN'];
  if (direct) return direct;
  const key = Object.keys(env).find((k) => k.endsWith('_READ_WRITE_TOKEN'));
  return key ? env[key] : undefined;
}

export async function POST(request: Request): Promise<Response> {
  const token = storeToken();
  if (!token) {
    return Response.json({ error: 'no blob store is attached to this deployment' }, { status: 503 });
  }
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return Response.json({ error: 'bad request' }, { status: 400 });
  }
  try {
    const json = await handleUpload({
      token,
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const preview = pathname.includes('/preview/');
        return {
          allowedContentTypes: ['audio/wav', 'audio/x-wav'],
          maximumSizeInBytes: preview ? MAX_PREVIEW : MAX_WAV,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ preview }),
        };
      },
      onUploadCompleted: async () => {
        // Nothing to do server-side: the page winds the pointer into the
        // spool itself once it has the URL, and only then.
      },
    });
    return Response.json(json);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
